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
      const scene = page.locator('.lpb-scene--enter');
      await expect(scene).toHaveAttribute('data-lpb-mode', 'enter');
      expect(await offset(scene, 2)).toBe(-50);

      await scene.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));
      await expect.poll(() => offset(scene, 2)).toBe(50);
      await expect(activeFrame(scene)).toHaveAttribute('data-frame', '1');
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
