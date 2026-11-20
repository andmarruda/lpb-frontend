import { expect, test, type Locator, type Page } from '@playwright/test';
import { FRAMEWORKS, open } from './helpers';

/** Scrolls the page so that `fraction` of the widget's pinned range has passed. */
async function scrollThrough(page: Page, widget: Locator, fraction: number): Promise<void> {
  await widget.evaluate((element, f) => {
    const box = element.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + box.top + (box.height - window.innerHeight) * f, behavior: 'instant' as ScrollBehavior });
  }, fraction);
}

const activeStep = (widget: Locator) => widget.locator('.lpb-scrolly__step.is-active');

for (const framework of FRAMEWORKS) {
  test.describe(`${framework} scrollytelling`, () => {
    test('vertical: pins the image and changes it at each step @mobile', async ({ page }) => {
      const errors = await open(page, `/${framework}/story`, framework);
      const widget = page.locator('.lpb-scrolly--vertical');
      await expect(widget).toHaveAttribute('data-lpb-mode', 'vertical');

      const media = widget.locator('.lpb-scrolly__media').first();
      expect(await media.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');

      for (const step of [1, 2, 0]) {
        await widget.locator('.lpb-scrolly__text').nth(step).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));
        await expect(activeStep(widget)).toHaveAttribute('data-step', String(step));
      }

      // Only the active image is shown, on its step's background colour
      await widget.locator('.lpb-scrolly__text').nth(1).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));
      await expect(activeStep(widget)).toHaveAttribute('data-step', '1');
      await expect.poll(() => widget.locator('.lpb-scrolly__media').nth(1).evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
      await expect.poll(() => widget.locator('.lpb-scrolly__media').nth(0).evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
      await expect.poll(() => widget.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(254, 243, 199)');
      expect(errors).toEqual([]);
    });

    test('vertical: places images by anchor, and per breakpoint', async ({ page }) => {
      await open(page, `/${framework}/story`, framework);
      const images = page.locator('.lpb-scrolly--vertical .lpb-scrolly__media img');
      const placement = (i: number) => images.nth(i).evaluate((img) => {
        const frame = img.parentElement!.getBoundingClientRect();
        const box = img.getBoundingClientRect();
        return { right: Math.round(frame.right - box.right), bottom: Math.round(frame.bottom - box.bottom), width: Math.round((box.width / frame.width) * 100) };
      });

      // Step 2 is anchored bottom-right at 40% wide
      expect(await placement(1)).toMatchObject({ right: 0, bottom: 0, width: 40 });

      await page.setViewportSize({ width: 600, height: 900 });
      // Mobile placement: bottom, 90% wide
      await expect.poll(async () => (await placement(1)).width).toBe(90);
      expect((await placement(1)).bottom).toBe(0);
    });

    test('horizontal: vertical scroll moves the pinned track sideways', async ({ page }) => {
      const errors = await open(page, `/${framework}/story`, framework);
      const widget = page.locator('.lpb-scrolly--horizontal');
      await expect(widget).toHaveAttribute('data-lpb-mode', 'horizontal');
      // The widget may not span the window: measure against its own viewport
      const frame = widget.locator('.lpb-scrolly__viewport');
      const viewport = await frame.evaluate((el) => Math.round(el.getBoundingClientRect().width));
      const trackX = () => frame.evaluate((el) => Math.round(el.firstElementChild!.getBoundingClientRect().left - el.getBoundingClientRect().left));

      await scrollThrough(page, widget, 0);
      await expect(activeStep(widget)).toHaveAttribute('data-step', '0');
      await expect.poll(trackX).toBe(0);

      await scrollThrough(page, widget, 0.5);
      await expect(activeStep(widget)).toHaveAttribute('data-step', '1');
      await expect.poll(async () => Math.abs((await trackX()) + viewport)).toBeLessThan(4);
      expect(await frame.evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(0);

      await scrollThrough(page, widget, 1);
      await expect(activeStep(widget)).toHaveAttribute('data-step', '2');
      await expect.poll(async () => Math.abs((await trackX()) + 2 * viewport)).toBeLessThan(4);
      await expect.poll(() => widget.locator('.lpb-scrolly__bar').evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(viewport);
      expect(errors).toEqual([]);
    });

    test('reduced motion turns horizontal into vertical', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page, `/${framework}/story`, framework);
      await expect(page.locator('.lpb-scrolly--horizontal')).toHaveAttribute('data-lpb-mode', 'vertical');
    });
  });
}
