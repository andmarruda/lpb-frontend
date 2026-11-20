import { expect, test } from '@playwright/test';
import { FRAMEWORKS, open } from './helpers';

const WIDGETS = ['heading', 'text', 'image', 'button', 'divider', 'spacer', 'icon', 'video', 'audio', 'html', 'map', 'alert', 'star-rating', 'counter', 'progress-bar', 'icon-box', 'image-box', 'icon-list', 'testimonial', 'tabs', 'accordion', 'social-icons', 'gallery', 'image-carousel', 'anchor', 'call-to-action', 'price-table', 'price-list', 'flip-box', 'countdown', 'animated-headline', 'blockquote', 'share-buttons', 'nav-menu', 'slides', 'testimonial-carousel', 'table-of-contents', 'form', 'code-highlight', 'hotspot', 'toggle', 'text-path', 'video-playlist', 'media-carousel', 'progress-tracker', 'search-form', 'author-box', 'off-canvas', 'scrollytelling'];

test('the head is rendered on the server @mobile', async ({ request }) => {
  const html = await (await request.get('/react/widgets')).text();
  expect(html).toContain('<title>Every widget | LPB demo</title>');
  expect(html).toContain('<meta name="description" content="Every widget built with Laravel Page Builder">');
  expect(html).toContain('<script type="application/json" id="lpb-page">');
  expect((await request.get('/react/draft-only')).status()).toBe(404);
});

for (const framework of FRAMEWORKS) {
  test.describe(framework, () => {
    test(`renders every widget without errors @mobile`, async ({ page }) => {
      const errors = await open(page, `/${framework}/widgets`, framework);
      for (const widget of WIDGETS) {
        await expect(page.locator(`[data-lpb-widget="${widget}"]`).first(), widget).toBeAttached();
      }
      await expect(page.locator('[data-lpb-missing]')).toHaveCount(0);
      await expect(page.locator('style[data-lpb-styles]')).toBeAttached();
      await expect(page).toHaveTitle('Every widget | LPB demo');
      expect(errors).toEqual([]);
    });

    test('tabs, accordion and the rotating headline respond', async ({ page }) => {
      await open(page, `/${framework}/widgets`, framework);
      const tabs = page.locator('[data-lpb-widget="tabs"]');
      await tabs.getByRole('tab', { name: 'Details' }).click();
      await expect(tabs.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true');
      await expect(tabs.getByRole('tabpanel').filter({ hasText: 'Second tab.' })).toBeVisible();
      await tabs.getByRole('tab', { name: 'Details' }).press('ArrowLeft');
      await expect(tabs.getByRole('tab', { name: 'Overview' })).toBeFocused();

      const accordion = page.locator('[data-lpb-widget="accordion"]');
      await accordion.getByText('Is it free?').click();
      await expect(accordion.locator('details').nth(1)).toHaveAttribute('open', '');
      await expect(accordion.locator('details').nth(0)).not.toHaveAttribute('open', '');

      await expect(page.locator('[data-lpb-widget="animated-headline"] .is-active')).toHaveCount(1);
    });

    test('counter, countdown and progress show values', async ({ page }) => {
      await open(page, `/${framework}/widgets`, framework);
      const counter = page.locator('[data-lpb-widget="counter"]');
      await counter.scrollIntoViewIfNeeded();
      await expect(counter.locator('[data-lpb-value]')).toHaveText('1,500', { timeout: 5000 });
      await expect(page.locator('[data-lpb-widget="countdown"] [data-unit="days"]')).toHaveText(/^0[23]$/);
      await expect(page.locator('[data-lpb-widget="progress-bar"] [role="progressbar"]')).toHaveAttribute('aria-valuenow', '80');
    });

    test('the nav menu loads from the delivery API', async ({ page }) => {
      await open(page, `/${framework}/widgets`, framework);
      const nav = page.locator('[data-lpb-widget="nav-menu"]');
      await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/react/home');
      // Submenus stay hidden until hover, so they are not in the accessibility tree yet
      await expect(nav.locator('.lpb-nav__submenu a', { hasText: 'Vue' })).toHaveAttribute('href', '/vue/widgets');
      await nav.getByRole('link', { name: 'Widgets' }).hover();
      await expect(nav.getByRole('link', { name: 'Vue' })).toBeVisible();
    });

    test('carousels, the gallery lightbox, share links and the table of contents work', async ({ page }) => {
      await open(page, `/${framework}/widgets`, framework);
      const carousel = page.locator('[data-lpb-widget="image-carousel"]');
      await carousel.getByRole('button', { name: 'Go to slide 2' }).click();
      await expect(carousel.getByRole('button', { name: 'Go to slide 2' })).toHaveAttribute('aria-current', 'true');

      await page.locator('[data-lpb-widget="gallery"] a').first().click();
      await expect(page.locator('dialog.lpb-lightbox')).toBeVisible();
      await page.locator('dialog.lpb-lightbox .lpb-lightbox__close').click();
      await expect(page.locator('dialog.lpb-lightbox')).toHaveCount(0);

      const share = page.locator('[data-lpb-widget="share-buttons"] a').first();
      expect(await share.getAttribute('href')).toContain(encodeURIComponent(page.url()));

      const toc = page.locator('[data-lpb-widget="table-of-contents"]');
      await expect(toc.getByRole('link', { name: 'Price table' })).toBeAttached();
      await toc.getByRole('link', { name: 'Price table' }).click();
      await expect(page).toHaveURL(/#price-table/);
    });

    test('playlist, toggle, off-canvas and the reading progress respond', async ({ page }) => {
      await open(page, `/${framework}/widgets`, framework);
      const playlist = page.locator('[data-lpb-widget="video-playlist"]');
      await playlist.getByRole('button', { name: /Second part/ }).click();
      await expect(playlist.locator('.lpb-playlist__stage iframe')).toHaveAttribute('src', 'https://player.vimeo.com/video/76979871');

      const toggle = page.locator('[data-lpb-widget="toggle"]');
      await toggle.getByText('Shipping').click();
      await toggle.getByText('Returns').click();
      await expect(toggle.locator('details[open]')).toHaveCount(2);

      const offCanvas = page.locator('[data-lpb-widget="off-canvas"]');
      await offCanvas.getByRole('button', { name: 'Menu' }).click();
      await expect(offCanvas.getByRole('dialog')).toBeVisible();
      await offCanvas.getByRole('button', { name: 'Close' }).click();
      await expect(offCanvas.getByRole('dialog')).toBeHidden();

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(page.locator('[data-lpb-widget="progress-tracker"] [role="progressbar"]')).toHaveAttribute('aria-valuenow', '100');
      await expect(page.locator('[data-lpb-widget="text-path"] textPath')).toHaveText('Text that follows a curve');
      await expect(page.locator('[data-lpb-widget="search-form"] input[type="search"]')).toHaveAttribute('name', 'q');
    });

    test('the form posts to the application and shows the success message', async ({ page }) => {
      await open(page, `/${framework}/widgets`, framework);
      const form = page.locator('[data-lpb-widget="form"]');
      await form.getByLabel('Name').fill('Ana');
      await form.getByLabel('E-mail').fill('ana@example.com');
      await form.getByLabel('Message').fill('Hello');
      const response = page.waitForResponse('/demo/contact');
      await form.getByRole('button', { name: 'Send' }).click();
      expect((await response).status()).toBe(200);
      await expect(form.getByRole('status')).toHaveText('Thanks! We will reply soon.');
    });

    test('the landing page renders slides, boxes and the call to action @mobile', async ({ page }) => {
      const errors = await open(page, `/${framework}/home`, framework);
      await expect(page.getByRole('heading', { name: 'Build pages in Laravel' })).toBeVisible();
      await expect(page.locator('.lpb-icon-box')).toHaveCount(3);
      await expect(page.getByRole('link', { name: 'Get started' })).toHaveAttribute('href', '/react/widgets');
      expect(errors).toEqual([]);
    });
  });
}
