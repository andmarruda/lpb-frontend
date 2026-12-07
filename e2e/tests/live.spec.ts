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

test('live: a scene plays when it is added and stays assembled until the finale (ADR 20)', async ({ request, page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const headers = await editor(request);
  const media = await (await request.get(`${API}/editor/media`, { headers })).json();
  const image = (media.data ?? media).find((item: { mime_type: string }) => item.mime_type === 'image/svg+xml');
  const created = await (await request.post(`${API}/editor/pages`, { headers, data: { title: 'Live scene', slug: `live-scene-${Date.now()}` } })).json();
  const { url } = await (await request.post(`${API}/editor/pages/${created.id}/live`, { headers })).json();

  await page.goto(`/react/home?live=${encodeURIComponent(url)}&record=1`);
  await expect(page.locator('.lpb-live')).toHaveClass(/lpb-live-record/);
  const scene = {
    id: ulid(), widget: 'scene', schema_version: 1, styles: [],
    config: { label: 'Vehicle', layers: [{ media: { $media: image.id }, alt: 'Vehicle', keyframes: [{ at: 0, x: -50 }, { at: 1, x: 50, easing: 'linear' }], placements: [{ anchor: 'center', width: '30%' }] }] },
  };
  const sceneBlock = { id: ulid(), type: 'flex', styles: [], children: [], widgets: [scene] };
  await save(request, headers, created.id, [sceneBlock], 'Adding the scene');
  const element = page.locator('.lpb-live-viewport .lpb-scene');
  const x = () => element.locator('.lpb-scene__layer').evaluate((el) => el.style.getPropertyValue('--lpb-scene-x'));
  // Held by the player on its still frame (static_at 1: the vehicle on the right)
  await expect(element).toHaveAttribute('data-lpb-held', '1', { timeout: 15_000 });
  await expect.poll(x, { timeout: 15_000 }).toBe('50');

  // A later change re-renders the page: the scene stays assembled
  await save(request, headers, created.id, [sceneBlock, hero(ulid(), ulid(), 'After the scene')], 'Adding a heading');
  await expect(page.locator('.lpb-live-viewport h1')).toHaveText('After the scene', { timeout: 15_000 });
  await expect(element).toHaveAttribute('data-lpb-held', '1');
  expect(await x()).toBe('50');

  expect((await request.delete(`${API}/editor/pages/${created.id}/live`, { headers })).status()).toBe(204);
  await expect(element).not.toHaveAttribute('data-lpb-held', '1', { timeout: 20_000 });
  expect(errors).toEqual([]);
});

