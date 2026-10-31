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

  it('sends the XSRF cookie on writes', async () => {
    document.cookie = 'XSRF-TOKEN=abc%3D';
    const fetch = vi.fn().mockResolvedValue(json(200, { status: 'published', revision_id: 'r' }));
    await new LpbClient({ fetch }).publish('p1');
    expect(fetch.mock.calls[0][1].headers['X-XSRF-TOKEN']).toBe('abc=');
  });
});
