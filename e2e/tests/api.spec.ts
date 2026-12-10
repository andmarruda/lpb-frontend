import { expect, test } from '@playwright/test';
import { FRAMEWORKS, editor, open, ulid } from './helpers';

const API = '/lpb/api';

test.describe('delivery API', () => {
  test('serves published pages with ETags and hides drafts', async ({ request }) => {
    const response = await request.get(`${API}/pages/widgets`);
    expect(response.status()).toBe(200);
    const payload = await response.json();
    expect(payload.format_version).toBe(1);
    expect(payload.revision_id).toBeTruthy();
    expect(payload.blocks.length).toBe(50);

    const etag = response.headers()['etag'];
    expect((await request.get(`${API}/pages/widgets`, { headers: { 'If-None-Match': etag } })).status()).toBe(304);
    expect((await request.get(`${API}/pages/draft-only`)).status()).toBe(404);

    const menu = await (await request.get(`${API}/menus/header`)).json();
    expect(menu.items.map((i: any) => i.label)).toEqual(['Home', 'Widgets']);
    expect(menu.items[1].children[0].label).toBe('Vue');
  });

  test('editor routes need an editor', async ({ request }) => {
    expect((await request.get(`${API}/editor/pages`, { headers: { Accept: 'application/json' } })).status()).toBe(401);
  });
});

test.describe('editor flow', () => {
  test('save, conflict, validation, publish, preview and rollback', async ({ request, page }) => {
    const headers = await editor(request);
    const slug = `e2e-${Date.now()}`;

    const created = await (await request.post(`${API}/editor/pages`, { headers, data: { title: 'E2E', slug } })).json();
    expect(created.status).toBe('draft');

    const tree = (title: string) => ({ blocks: [{ id: ulid(), type: 'flex', styles: [], children: [], widgets: [{ id: ulid(), widget: 'heading', schema_version: 1, config: { text: title, tag: 'h1' }, styles: [] }] }] });
    const saved = await request.put(`${API}/editor/pages/${created.id}/tree`, { headers, data: { tree: tree('First'), expected_version: created.tree_version } });
    expect(saved.status()).toBe(200);
    const version = (await saved.json()).tree_version;

    const conflict = await request.put(`${API}/editor/pages/${created.id}/tree`, { headers, data: { tree: tree('Stale'), expected_version: created.tree_version } });
    expect(conflict.status()).toBe(409);
    expect((await conflict.json()).current_version).toBe(version);

    const invalid = tree('x');
    invalid.blocks[0].widgets[0].config.tag = 'marquee';
    const rejected = await request.put(`${API}/editor/pages/${created.id}/tree`, { headers, data: { tree: invalid, expected_version: version } });
    expect(rejected.status()).toBe(422);
    expect((await rejected.json()).errors[0].path).toBe('/blocks/0/widgets/0/config/tag');

    const first = await (await request.post(`${API}/editor/pages/${created.id}/publish`, { headers })).json();
    expect((await (await request.get(`${API}/pages/${slug}`)).json()).blocks[0].widgets[0].config.text).toBe('First');

    await request.put(`${API}/editor/pages/${created.id}/tree`, { headers, data: { tree: tree('Second'), expected_version: version } });
    const preview = await (await request.post(`${API}/editor/pages/${created.id}/preview-token`, { headers })).json();
    expect((await (await request.get(preview.url)).json()).blocks[0].widgets[0].config.text).toBe('Second');
    expect((await (await request.get(`${API}/pages/${slug}`)).json()).blocks[0].widgets[0].config.text).toBe('First');

    await request.post(`${API}/editor/pages/${created.id}/publish`, { headers });
    expect((await (await request.get(`${API}/pages/${slug}`)).json()).blocks[0].widgets[0].config.text).toBe('Second');

    await request.post(`${API}/editor/pages/${created.id}/rollback/${first.revision_id}`, { headers });
    expect((await (await request.get(`${API}/pages/${slug}`)).json()).blocks[0].widgets[0].config.text).toBe('First');

    await open(page, `/react/${slug}`, 'react');
    await expect(page.getByRole('heading', { name: 'First', level: 1 })).toBeVisible();

    await request.post(`${API}/editor/pages/${created.id}/unpublish`, { headers });
    expect((await request.get(`${API}/pages/${slug}`)).status()).toBe(404);
  });
});

test.describe('security', () => {
  test('stored markup cannot run scripts in any renderer', async ({ request, page }) => {
    const headers = await editor(request);
    const slug = `xss-${Date.now()}`;
    const created = await (await request.post(`${API}/editor/pages`, { headers, data: { title: '<script>window.__xss=1</script>', slug } })).json();
    const widget = (name: string, config: Record<string, unknown>) => ({ id: ulid(), widget: name, schema_version: 1, config, styles: [] });
    const tree = { blocks: [{ id: ulid(), type: 'flex', styles: [], children: [], widgets: [
      widget('text', { content: '<p>Hi<img src="x" onerror="window.__xss=1"><script>window.__xss=1</script><a href="javascript:window.__xss=1">x</a></p>' }),
      widget('heading', { text: '<img src=x onerror="window.__xss=1">', link: { url: '/safe' } }),
      widget('button', { text: 'Go', link: { url: '#go' } }),
      widget('accordion', { items: [{ title: '<b>t</b>', content: '<svg onload="window.__xss=1"></svg>' }] }),
    ] }] };

    // Laravel refuses script URLs in link fields outright
    const scripted = JSON.parse(JSON.stringify(tree));
    scripted.blocks[0].widgets[2].config.link.url = 'javascript:window.__xss=1';
    const refused = await request.put(`${API}/editor/pages/${created.id}/tree`, { headers, data: { tree: scripted, expected_version: created.tree_version } });
    expect(refused.status()).toBe(422);
    expect((await refused.json()).errors[0].path).toBe('/blocks/0/widgets/2/config/link/url');

    expect((await request.put(`${API}/editor/pages/${created.id}/tree`, { headers, data: { tree, expected_version: created.tree_version } })).status()).toBe(200);
    expect((await request.post(`${API}/editor/pages/${created.id}/publish`, { headers })).status()).toBe(200);

    for (const framework of FRAMEWORKS) {
      await open(page, `/${framework}/${slug}`, framework);
      await page.locator('a').first().click({ trial: true }).catch(() => {});
      await page.getByRole('link', { name: 'Go' }).click({ timeout: 2000 }).catch(() => {});
      expect(await page.evaluate(() => (window as any).__xss), framework).toBeUndefined();
      await expect(page.locator('script:not([type="application/json"]):not([type="application/ld+json"]):not([type="module"])')).toHaveCount(0);
      // The structured data carries the title, escaped so it cannot close its script element
      for (const data of await page.locator('script[type="application/ld+json"]').allTextContents()) {
        expect(data, framework).not.toContain('<');
      }
    }
  });
});
