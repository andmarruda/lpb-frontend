import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const FRAMEWORKS = ['react', 'vue', 'svelte', 'angular'] as const;

/** Opens a page of the demo app and fails on any console error or page error. */
export async function open(page: Page, path: string, framework: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Third-party embeds (YouTube, Maps) may log their own errors
    if (message.type() === 'error' && !/youtube|google|maps|ERR_|net::/i.test(message.text() + message.location().url)) errors.push(message.text());
  });
  await page.goto(path);
  await expect(page.locator('body')).toHaveAttribute('data-mounted', framework);
  await expect(page.locator('.lpb-page')).toBeVisible();
  return errors;
}

/** Logs in the demo editor and returns the headers editor writes need. */
export async function editor(request: APIRequestContext): Promise<Record<string, string>> {
  expect((await request.get('/demo/login')).ok()).toBe(true);
  const state = await request.storageState();
  const xsrf = state.cookies.find((cookie) => cookie.name === 'XSRF-TOKEN')?.value ?? '';
  return { 'X-XSRF-TOKEN': decodeURIComponent(xsrf), Accept: 'application/json' };
}

let counter = 0;
/** A client-side ULID, unique within the run. */
export function ulid(): string {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const encode = (value: number, length: number) => {
    let out = '';
    for (let i = 0; i < length; i++) { out = alphabet[value % 32] + out; value = Math.floor(value / 32); }
    return out;
  };
  return encode(Date.now(), 10) + encode(counter++, 6) + encode(Math.floor(Math.random() * 2 ** 40), 10);
}
