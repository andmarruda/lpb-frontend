/**
 * Prerenders the fixtures with svelte/server before the jsdom tests run.
 * .svelte files are compiled for the server here (Vite's SSR loader) and for
 * the browser in the tests, as in an application that prerenders and then
 * hydrates.
 */
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createServer } from 'vite';
import type { TestProject } from 'vitest/node';
import type { renderFixtures } from './server-render.js';

export default async function setup(project: TestProject): Promise<void> {
  const vite = await createServer({
    configFile: false, root: fileURLToPath(new URL('..', import.meta.url)), plugins: [svelte()],
    server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent',
  });
  try {
    const module = await vite.ssrLoadModule('/test/server-render.ts') as { renderFixtures: typeof renderFixtures };
    project.provide('svelteServer', module.renderFixtures());
  } finally {
    await vite.close();
  }
}

declare module 'vitest' {
  export interface ProvidedContext {
    svelteServer: ReturnType<typeof renderFixtures>;
  }
}
