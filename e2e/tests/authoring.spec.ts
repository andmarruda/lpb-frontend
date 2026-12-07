import { expect, test, type APIRequestContext } from '@playwright/test';
import { editor, open, ulid } from './helpers';

const API = '/lpb/api';

/** A drawing with loose content (the "base" part), a group cropped to its box and an unsafe script. */
const DRAWING = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" onload="alert(1)">
  <script>alert(1)</script>
  <defs><linearGradient id="sky"><stop offset="0" stop-color="#bae6fd"/><stop offset="1" stop-color="#e0f2fe"/></linearGradient></defs>
  <rect width="1600" height="1000" fill="url(#sky)"/>
  <g id="sun" data-lpb-box="1200 100 200 200" data-lpb-origin="1300 200"><title>The sun</title><circle cx="1300" cy="200" r="100" fill="#facc15"/></g>
  <g id="tree" data-lpb-depth="0.5"><rect x="200" y="500" width="100" height="400" fill="#16a34a"/></g>
</svg>`;

async function createPage(request: APIRequestContext, headers: Record<string, string>, slug: string, blocks: unknown[]): Promise<{ id: string; version: number }> {
  const created = await (await request.post(`${API}/editor/pages`, { headers, data: { title: slug, slug } })).json();
  const current = await (await request.get(`${API}/editor/pages/${created.id}`, { headers })).json();
  const saved = await request.put(`${API}/editor/pages/${created.id}/tree`, { headers, data: { tree: { blocks }, expected_version: current.tree_version } });
  expect(saved.status(), await saved.text()).toBe(200);
  return { id: created.id, version: (await saved.json()).tree_version };
}

test('a layered SVG becomes a scene whose layers sit where they were drawn (ADR 18)', async ({ request, page }) => {
  const headers = await editor(request);
  const imported = await request.post(`${API}/editor/media/scene-svg`, {
    headers, multipart: { file: { name: 'scene.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(DRAWING) } },
  });
  expect(imported.status()).toBe(201);
  const { media, scene } = await imported.json();
  expect(scene.aspect).toBe('8:5');
  expect(scene.layers.map((layer: any) => layer.media.part)).toEqual(['base', 'sun', 'tree']);
  expect(scene.layers[1]).toMatchObject({ alt: 'The sun', origin: { x: 50, y: 50 }, placements: [{ anchor: 'top-left', offset_x: '75%', offset_y: '10%', width: '12.5%' }] });
  expect(scene.layers[2].depth).toBe(0.5);

  // Parts are served sanitized, each with only the definitions it uses
  const parts = Object.fromEntries(media.parts.map((part: any) => [part.name, part.url]));
  const base = await (await request.get(parts.base)).text();
  expect(base).toContain('linearGradient');
  expect(base).not.toMatch(/script|onload/i);
  expect(await (await request.get(parts.sun)).text()).not.toContain('linearGradient');

  const slug = `svg-scene-${Date.now()}`;
  const { id } = await createPage(request, headers, slug, [{
    id: ulid(), type: 'flex', styles: [], children: [],
    widgets: [{ id: ulid(), widget: 'scene', schema_version: 1, styles: [], config: { label: 'Imported', trigger: 'enter', ...scene } }],
  }]);
  expect((await request.post(`${API}/editor/pages/${id}/publish`, { headers })).status()).toBe(200);

  const errors = await open(page, `/react/${slug}`, 'react');
  const box = page.locator('.lpb-scene__box');
  await expect(box).toBeVisible();
  await expect.poll(() => page.locator('.lpb-scene__layer img').evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
  const place = (i: number) => page.locator(`.lpb-scene__layer[data-layer="${i}"]`).evaluate((layer) => {
    const frame = layer.closest('.lpb-scene__box')!.getBoundingClientRect();
    const rect = layer.getBoundingClientRect();
    const r = (n: number) => Math.round(n * 100) / 100;
    return [r((rect.left - frame.left) / frame.width), r((rect.top - frame.top) / frame.height), r(rect.width / frame.width), r(rect.height / frame.height)];
  });
  expect(await place(0)).toEqual([0, 0, 1, 1]);
  expect(await place(1)).toEqual([0.75, 0.1, 0.13, 0.2]);
  expect(errors).toEqual([]);
});

test('a patch changes only what it names and keeps the version check (ADR 19)', async ({ request }) => {
  const headers = await editor(request);
  const [block, heading] = [ulid(), ulid()];
  const { id, version } = await createPage(request, headers, `patch-${Date.now()}`, [{
    id: block, type: 'flex', styles: [], children: [],
    widgets: [{ id: heading, widget: 'heading', schema_version: 1, styles: [], config: { text: 'Before', tag: 'h1' } }],
  }]);

  const text = ulid();
  const patched = await request.patch(`${API}/editor/pages/${id}/tree`, {
    headers,
    data: {
      expected_version: version,
      ops: [
        { op: 'set', id: heading, path: '/text', value: 'After' },
        { op: 'insert', parent: block, after: heading, node: { id: text, widget: 'heading', schema_version: 1, styles: [], config: { text: 'Second', tag: 'h2' } } },
      ],
    },
  });
  expect(patched.status()).toBe(200);
  const result = await patched.json();
  expect(result).toEqual({ tree_version: version + 1, changed: [heading, text] });

  const tree = await (await request.get(`${API}/editor/pages/${id}`, { headers })).json();
  const widgets = tree.tree?.blocks?.[0]?.widgets ?? tree.blocks?.[0]?.widgets;
  expect(widgets.map((w: any) => w.config.text)).toEqual(['After', 'Second']);

  const stale = await request.patch(`${API}/editor/pages/${id}/tree`, { headers, data: { expected_version: version, ops: [{ op: 'remove', id: text }] } });
  expect(stale.status()).toBe(409);
  const unknown = await request.patch(`${API}/editor/pages/${id}/tree`, { headers, data: { expected_version: version + 1, ops: [{ op: 'remove', id: ulid() }] } });
  expect(unknown.status()).toBe(422);
  expect((await unknown.json()).errors[0].path).toBe('/ops/0');
});
