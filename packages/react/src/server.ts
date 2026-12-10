/**
 * Server rendering of a page with React (ADR 23). A separate entry,
 * `@andmarruda/lpb-react/server`, so client bundles do not carry
 * react-dom/server.
 */
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { LpbPage, type LpbPageProps } from './LpbPage.js';

export type PrerenderProps = Omit<LpbPageProps, 'payload' | 'fallback'>;

/**
 * HTML of `<LpbPage>` for the page's `#lpb-app` element, rendered with
 * react-dom/server: built-in widgets and the application's React widget
 * components. Hydrate it with `mountPage` and the same props.
 */
export function prerender(payload: LpbPageProps['payload'], props: PrerenderProps = {}): string {
  if (!payload) return '';
  // React writes <link rel="preload"> hints for eager images before the
  // markup; inside #lpb-app they are not part of the page and the client
  // render has none, so they are left out
  return renderToString(createElement(LpbPage, { ...props, payload })).replace(/^(?:<link rel="preload"[^>]*>)+/, '');
}
