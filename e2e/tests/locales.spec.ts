import { expect, test } from '@playwright/test';
import { FRAMEWORKS, open } from './helpers';

// Language versions of a page (ADR 22 of the Laravel package): the seeded
// "servicos" page is in Brazilian Portuguese, with an English version
test.describe('language versions', () => {
  test('the payload carries the language, direction and alternates', async ({ request }) => {
    const page = await (await request.get('/lpb/api/pages/servicos')).json();
    expect([page.locale, page.dir]).toEqual(['pt-BR', 'ltr']);
    expect(page.alternates.map((alternate: { locale: string }) => alternate.locale).sort()).toEqual(['en', 'pt-BR', 'x-default']);

    const english = await (await request.get('/lpb/api/pages/services?locale=en')).json();
    expect(english.locale).toBe('en');
    expect(english.blocks[0].widgets[0].config.text).toBe('Fast service');
  });

  for (const framework of FRAMEWORKS) {
    test(`${framework} renders each language`, async ({ page }) => {
      const errors = await open(page, `/${framework}/servicos`, framework);
      await expect(page.locator('.lpb-page')).toHaveAttribute('lang', 'pt-BR');
      await expect(page.locator('.lpb-page')).toHaveAttribute('dir', 'ltr');
      await expect(page.locator('h1')).toHaveText('Atendimento rápido');
      await expect(page.locator('.lpb-counter [data-lpb-value]')).toHaveText('12.500');

      errors.push(...await open(page, `/${framework}/services?locale=en`, framework));
      await expect(page.locator('.lpb-page')).toHaveAttribute('lang', 'en');
      await expect(page.locator('h1')).toHaveText('Fast service');
      await expect(page.locator('.lpb-counter')).toContainText('Customers served');
      await expect(page.locator('.lpb-counter [data-lpb-value]')).toHaveText('12,500');
      expect(errors).toEqual([]);
    });
  }
});
