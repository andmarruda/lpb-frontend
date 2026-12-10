import { createApp, createSSRApp, h, type App } from 'vue';
import { isPrerendered } from '@andmarruda/lpb-core';
import { LpbPage } from './LpbPage.js';

/** Props of LpbPage (payload, components, renderers, resolveMedia, apiBase, breakpoints, static). */
export type LpbPageProps = InstanceType<typeof LpbPage>['$props'];

/**
 * Mounts `LpbPage` on an element. When the element already holds the
 * prerendered page (ADR 23, `prerender` from `@andmarruda/lpb-vue/server`)
 * the app is created with createSSRApp and hydrates it; otherwise it is
 * rendered with createApp. `configure` runs before mounting (plugins,
 * global components). Returns the mounted app.
 */
export function mountPage(element: Element, props: LpbPageProps, configure?: (app: App) => void): App {
  const app = (isPrerendered(element) ? createSSRApp : createApp)({ render: () => h(LpbPage, props) });
  configure?.(app);
  app.mount(element);
  return app;
}
