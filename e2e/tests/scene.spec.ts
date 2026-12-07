import { expect, test, type Locator, type Page } from '@playwright/test';
import { FRAMEWORKS, open } from './helpers';

/** Scrolls the page so that `fraction` of the scene's pinned range has passed. */
async function scrollThrough(page: Page, scene: Locator, fraction: number): Promise<void> {
  await scene.evaluate((element, f) => {
    const box = element.getBoundingClientRect();
    const stage = element.querySelector('.lpb-scene__stage')!.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + box.top + (box.height - stage.height) * f, behavior: 'instant' as ScrollBehavior });
  }, fraction);
}

/** Horizontal offset of a layer's centre from the stage's centre, in percent of the stage width. */
const offset = (scene: Locator, layer: number) => scene.evaluate((element, i) => {
  const stage = element.querySelector('.lpb-scene__stage')!.getBoundingClientRect();
  const box = element.querySelector(`.lpb-scene__layer[data-layer="${i}"]`)!.getBoundingClientRect();
  return Math.round(((box.left + box.width / 2 - (stage.left + stage.width / 2)) / stage.width) * 100) + 0;
}, layer);

const activeFrame = (scene: Locator) => scene.locator('.lpb-scene__frame.is-active');

for (const framework of FRAMEWORKS) {
  test.describe(`${framework} scene`, () => {
    test('scroll: pins the stage and moves layers with the scroll @mobile', async ({ page }) => {
      const errors = await open(page, `/${framework}/story`, framework);
      const scene = page.locator('.lpb-scene--scroll');
      await expect(scene).toHaveAttribute('data-lpb-mode', 'scroll');

      await scrollThrough(page, scene, 0);
      await expect.poll(() => offset(scene, 2)).toBe(-50);
      await expect(activeFrame(scene)).toHaveAttribute('data-frame', '0');
      await expect(scene.locator('.lpb-scene__caption').nth(0)).toHaveClass(/is-visible/);

      await scrollThrough(page, scene, 0.5);
      await expect.poll(() => offset(scene, 2)).toBe(0);
      expect(await scene.locator('.lpb-scene__stage').evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(0);

      // The pose changes at 0.5 (step easing)
      await scrollThrough(page, scene, 0.6);
      await expect(activeFrame(scene)).toHaveAttribute('data-frame', '1');
      await expect(scene.locator('.lpb-scene__caption').nth(0)).not.toHaveClass(/is-visible/);

      await scrollThrough(page, scene, 1);
      await expect.poll(() => offset(scene, 2)).toBe(50);
      await expect(scene.locator('.lpb-scene__caption').nth(1)).toHaveClass(/is-visible/);
      // The caption list is for screen readers while animating
      expect(await scene.locator('.lpb-scene__captions').evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(1);
      expect(errors).toEqual([]);
    });

    test('enter: plays once when shown', async ({ page }) => {
      const errors = await open(page, `/${framework}/story`, framework);
      const scene = page.locator('.lpb-scene--enter').first();
      await expect(scene).toHaveAttribute('data-lpb-mode', 'enter');
      expect(await offset(scene, 2)).toBe(-50);

      await scene.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));
      await expect.poll(() => offset(scene, 2)).toBe(50);
      await expect(activeFrame(scene)).toHaveAttribute('data-frame', '1');
      expect(errors).toEqual([]);
    });

    test('runtimes: Lottie and glTF layers load on demand and follow the progress', async ({ page }) => {
      const errors = await open(page, `/${framework}/story`, framework);
      const scene = page.locator('.lpb-scene', { has: page.locator('.lpb-scene__layer--lottie') });
      const lottie = scene.locator('.lpb-scene__layer--lottie');
      const model = scene.locator('.lpb-scene__layer--model');
      const seek = (progress: number) => scene.evaluate((el, p) => { el.dispatchEvent(new CustomEvent('lpb:scene-seek', { detail: { progress: p } })); }, progress);

      // Far from the viewport nothing is loaded: posters only
      await expect(lottie.locator('.lpb-scene__poster')).toBeAttached();
      expect(await scene.locator('svg, canvas').count()).toBe(0);

      await scene.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));
      await expect(lottie).toHaveClass(/is-ready/);
      await expect(model).toHaveClass(/is-ready/);

      // Lottie: the square moves right with the progress
      const squareX = () => lottie.locator('svg path').first().evaluate((el) => Math.round(el.getBoundingClientRect().left));
      await seek(0);
      const start = await squareX();
      await seek(1);
      await expect.poll(async () => (await squareX()) - start).toBeGreaterThan(10);

      // Model: the quad covers the centre of its canvas at 0 and has slid away at 1 (read right after the render)
      const centreAlpha = (progress: number) => scene.evaluate((el, p) => {
        el.dispatchEvent(new CustomEvent('lpb:scene-seek', { detail: { progress: p } }));
        const canvas = el.querySelector<HTMLCanvasElement>('.lpb-scene__layer--model canvas')!;
        const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext;
        const pixel = new Uint8Array(4);
        gl.readPixels(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return pixel[3];
      }, progress);
      expect(await centreAlpha(0)).toBeGreaterThan(0);
      expect(await centreAlpha(1)).toBe(0);

      // Far away again, the model gives its WebGL context back and shows its poster; Lottie stays
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }));
      await expect(model).not.toHaveClass(/is-ready/);
      expect(await model.locator('canvas').count()).toBe(0);
      await expect(lottie).toHaveClass(/is-ready/);
      expect(errors).toEqual([]);
    });

    test('reduced motion shows the still frame and the captions', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page, `/${framework}/story`, framework);
      const scene = page.locator('.lpb-scene--scroll');
      expect(await scene.getAttribute('data-lpb-mode')).toBeNull();
      expect(await offset(scene, 2)).toBe(50);
      await expect(scene.locator('.lpb-scene__captions')).toBeVisible();
      await expect(scene.locator('.lpb-scene__caption').first()).toBeHidden();
    });
  });
}

for (const framework of FRAMEWORKS) {
  test.describe(`${framework} scene motion v2 (ADR 17)`, () => {
    test('a fixed aspect, a camera by depth, an origin, loops and frame playback', async ({ page }) => {
      const errors = await open(page, `/${framework}/story`, framework);
      const scene = page.locator('.lpb-scene', { has: page.locator('[aria-label="Motion"]') });
      await scene.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));
      await expect(scene).toHaveAttribute('data-lpb-mode', 'enter');

      // The box keeps 16:10 inside the stage, with bands around it
      const ratio = await scene.locator('.lpb-scene__box').evaluate((el) => el.getBoundingClientRect().width / el.getBoundingClientRect().height);
      expect(ratio).toBeCloseTo(1.6, 1);
      expect(await scene.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(17, 24, 39)');

      // Camera: depth 0 zooms with it, the far background (depth 1) stays
      await scene.evaluate((el) => { el.dispatchEvent(new CustomEvent('lpb:scene-seek', { detail: { progress: 1 } })); });
      const cams = scene.locator('.lpb-scene__cam');
      await expect.poll(() => cams.nth(1).evaluate((el) => el.style.transform)).toContain('scale(2)');
      expect(await cams.nth(0).evaluate((el) => el.style.transform)).toBe('');

      // Origin: the arm turns around its bottom-left corner
      const arm = scene.locator('.lpb-scene__layer[data-layer="1"]');
      expect(await arm.evaluate((el) => { const s = getComputedStyle(el); return s.transformOrigin.split(' ')[0]; })).toBe('0px');

      // The loop moves the arm and the walker changes frames in time, without scrolling
      const y = () => arm.evaluate((el) => el.style.getPropertyValue('--lpb-scene-y'));
      const first = await y();
      await expect.poll(y).not.toBe(first);
      const frame = () => scene.locator('.lpb-scene__layer[data-layer="2"] .lpb-scene__frame.is-active').getAttribute('data-frame');
      const before = await frame();
      await expect.poll(frame).not.toBe(before);
      expect(errors).toEqual([]);
    });

    test('a still for screenshots from the URL hash (ADR 20)', async ({ page }) => {
      const errors = await open(page, `/${framework}/story#lpb-still=@0.5`, framework);
      await expect(page.locator('html')).toHaveAttribute('data-lpb-ready', '1', { timeout: 15_000 });
      const scene = page.locator('.lpb-scene--scroll');
      await expect(scene).toHaveAttribute('data-lpb-still', '1');
      await expect(scene).not.toHaveAttribute('data-lpb-mode', /.*/);
      // Half way: the vehicle is at the centre, and the caption is shown over the picture
      expect(await offset(scene, 2)).toBe(0);
      expect(errors).toEqual([]);
    });
  });
}
