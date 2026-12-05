import { expect, test, type APIRequestContext } from '@playwright/test';
import { FRAMEWORKS, editor, ulid } from './helpers';

const API = '/lpb/api';

/** Saves a tree through the editor API, with optional narration for the live session. */
async function save(request: APIRequestContext, headers: Record<string, string>, pageId: string, blocks: unknown[], narration?: string): Promise<void> {
  const current = await (await request.get(`${API}/editor/pages/${pageId}`, { headers })).json();
  const response = await request.put(`${API}/editor/pages/${pageId}/tree`, { headers, data: { tree: { blocks }, expected_version: current.tree_version, narration } });
  expect(response.status()).toBe(200);
}

const hero = (blockId: string, widgetId: string, text: string) => ({
  id: blockId, type: 'flex', styles: [], children: [],
  widgets: [{ id: widgetId, widget: 'heading', schema_version: 1, config: { text, tag: 'h1' }, styles: [] }],
});

for (const framework of FRAMEWORKS) {
  test(`${framework} live: follows a session as the page is built`, async ({ request, page }) => {
    // One run over polling: the fallback when streams are not possible
    if (framework === 'react') await page.addInitScript(() => { delete (window as any).EventSource; });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    const headers = await editor(request);
    const created = await (await request.post(`${API}/editor/pages`, { headers, data: { title: 'Live', slug: `live-${framework}-${Date.now()}` } })).json();
    const started = await request.post(`${API}/editor/pages/${created.id}/live`, { headers });
    expect(started.status()).toBe(201);
    const { url } = await started.json();

    await page.goto(`/${framework}/home?live=${encodeURIComponent(url)}`);
    await expect(page.locator('body')).toHaveAttribute('data-mounted', framework);
    const viewport = page.locator('.lpb-live-viewport');
    await expect(page.locator('.lpb-live')).toHaveAttribute('data-frame', '16:9');
    await expect(viewport).toHaveAttribute('aria-busy', 'true');

    const [block, widget] = [ulid(), ulid()];
    await save(request, headers, created.id, [hero(block, widget, 'Emergency in minutes')], 'Adding the hero');
    await expect(page.locator('.lpb-live-say')).toHaveText('Adding the hero');
    await expect(viewport.locator('h1')).toHaveText('Emergency in minutes', { timeout: 15_000 });

    await save(request, headers, created.id, [hero(block, widget, 'Help in minutes'), hero(ulid(), ulid(), 'Second section')]);
    await expect(viewport.locator('h1')).toHaveText(['Help in minutes', 'Second section'], { timeout: 15_000 });

    expect((await request.delete(`${API}/editor/pages/${created.id}/live`, { headers })).status()).toBe(204);
    await expect(viewport).not.toHaveAttribute('aria-busy', 'true', { timeout: 15_000 });
    expect(errors).toEqual([]);
  });
}
