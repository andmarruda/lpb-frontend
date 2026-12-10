/**
 * Server rendering of a page with Vue (ADR 23). A separate entry,
 * `@andmarruda/lpb-vue/server`, so client bundles do not carry
 * vue/server-renderer.
 */
import { createSSRApp, h, type App } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { LpbPage } from './LpbPage.js';
import type { LpbPageProps } from './mount.js';

export type PrerenderProps = Omit<LpbPageProps, 'payload'>;

/**
 * HTML of `LpbPage` for the page's `#lpb-app` element, rendered with
 * vue/server-renderer: built-in widgets and the application's Vue widget
 * components. Asynchronous, as Vue's renderToString is. Hydrate it with
 * `mountPage` and the same props. `configure` runs before rendering.
 */
export async function prerender(payload: LpbPageProps['payload'], props: PrerenderProps = {}, configure?: (app: App) => void): Promise<string> {
  if (!payload) return '';
  const app = createSSRApp({ render: () => h(LpbPage, { ...props, payload }) });
  configure?.(app);
  return renderToString(app);
}
