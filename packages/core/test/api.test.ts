import { describe, expect, it, vi } from 'vitest';
import { ConflictError, LpbClient, ValidationError } from '../src/index.js';

const json = (status: number, body: unknown) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('LpbClient', () => {
  it('reads published pages and returns null when unpublished', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(json(200, { blocks: [] })).mockResolvedValueOnce(json(404, { message: 'x' }));
    const client = new LpbClient({ baseUrl: 'https://site.test/lpb/api/', fetch });

    expect(await client.page('home')).toEqual({ blocks: [] });
    expect(await client.page('gone')).toBeNull();
    expect(fetch.mock.calls[0][0]).toBe('https://site.test/lpb/api/pages/home');
  });

  it('reads a page in a language', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(json(200, { blocks: [], locale: 'pt-BR' }));
    const client = new LpbClient({ baseUrl: 'https://site.test/lpb/api', fetch });

    expect(await client.page('servicos', 'pt-BR')).toEqual({ blocks: [], locale: 'pt-BR' });
    expect(fetch.mock.calls[0][0]).toBe('https://site.test/lpb/api/pages/servicos?locale=pt-BR');
  });

  it('saves trees and maps conflicts and validation errors', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(json(200, { tree_version: 4, blocks: [] }))
      .mockResolvedValueOnce(json(409, { message: 'changed', current_version: 7 }))
      .mockResolvedValueOnce(json(422, { message: 'bad', errors: [{ path: '/blocks/0/type', message: 'x' }] }));
    const client = new LpbClient({ fetch });

    expect((await client.saveTree('p1', { blocks: [] }, 3)).tree_version).toBe(4);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/lpb/api/editor/pages/p1/tree');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ tree: { blocks: [] }, expected_version: 3 });

    await expect(client.saveTree('p1', { blocks: [] }, 3)).rejects.toMatchObject({ constructor: ConflictError, currentVersion: 7 });
    const error = await client.saveTree('p1', { blocks: [] }, 7).catch((e) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.errors[0].path).toBe('/blocks/0/type');
  });

  it('uploads and replaces media as multipart', async () => {
    const fetch = vi.fn().mockResolvedValue(json(201, { id: 5, url: '/storage/a.png' }));
    const client = new LpbClient({ fetch });
    const file = new File([new Uint8Array([1, 2])], 'a.png', { type: 'image/png' });

    expect((await client.uploadMedia(file, { alt: 'A', disk: 'r2' })).id).toBe(5);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/lpb/api/editor/media/upload');
    expect(init.headers['Content-Type']).toBeUndefined();
    expect((init.body as FormData).get('alt')).toBe('A');
    expect((init.body as FormData).get('disk')).toBe('r2');
    expect(((init.body as FormData).get('file') as File).name).toBe('a.png');

    await client.replaceMedia(5, file);
    expect(fetch.mock.calls[1][0]).toBe('/lpb/api/editor/media/5/replace');
  });

  it('sends the XSRF cookie on writes', async () => {
    document.cookie = 'XSRF-TOKEN=abc%3D';
    const fetch = vi.fn().mockResolvedValue(json(200, { status: 'published', revision_id: 'r' }));
    await new LpbClient({ fetch }).publish('p1');
    expect(fetch.mock.calls[0][1].headers['X-XSRF-TOKEN']).toBe('abc=');
  });

  it('starts, narrates and ends live sessions, and saves with narration', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(json(201, { id: 's1', url: 'https://site.test/lpb/api/live/t?signature=x', expires_at: 'later' }))
      .mockResolvedValueOnce(json(200, { tree_version: 2, blocks: [] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = new LpbClient({ fetch });

    expect((await client.startLive('p1')).url).toContain('/live/t');
    await client.saveTree('p1', { blocks: [] }, 1, 'Adding the hero');
    await client.sayLive('p1', 'Thinking');
    await client.endLive('p1');

    expect(fetch.mock.calls.map(([url, init]) => `${init.method} ${url}`)).toEqual([
      'POST /lpb/api/editor/pages/p1/live', 'PUT /lpb/api/editor/pages/p1/tree', 'POST /lpb/api/editor/pages/p1/live/say', 'DELETE /lpb/api/editor/pages/p1/live',
    ]);
    expect(JSON.parse(fetch.mock.calls[1][1].body).narration).toBe('Adding the hero');
    expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({ text: 'Thinking' });
  });
});
