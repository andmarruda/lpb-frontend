/**
 * Server rendering of a page (ADR 23): the HTML a published page carries in
 * `#lpb-app`, so crawlers and link preview bots read the content without
 * running JavaScript. Framework packages hydrate it instead of building it
 * again. Runs without a DOM (Node, workers, the browser).
 */
import { renderPage, type PageRenderOptions } from './render.js';
import { treeCss } from './styles.js';
import { DEFAULT_BREAKPOINTS, type Breakpoints, type PagePayload } from './types.js';
import { renderToString, type SlotNode } from './vnode.js';

export interface PrerenderOptions extends PageRenderOptions {
  breakpoints?: Breakpoints;
  /** Extra class of the page element, after `lpb-page`. */
  className?: string;
  /** HTML of widgets rendered by application components; without it they render an empty placeholder. */
  slot?: (node: SlotNode) => string;
}

/**
 * HTML of a page: the page's scoped CSS in `<style data-lpb-styles>` followed
 * by `<div class="lpb-page">`, the same structure the framework components
 * render on the client. Empty without a payload.
 */
export function prerender(payload: Pick<PagePayload, 'blocks' | 'locale' | 'dir'> | null | undefined, options: PrerenderOptions = {}): string {
  if (!payload) return '';
  const { breakpoints = DEFAULT_BREAKPOINTS, className, slot, ...renderOptions } = options;
  const page = renderPage(payload, renderOptions);
  if (page.kind === 'element' && className) page.attrs.class = `lpb-page ${className}`;
  // treeCss cannot contain markup: values are stripped of < and >, and
  // selectors are built from known states and [a-z0-9] node ids; "<" is
  // escaped anyway so a stylesheet can never close the <style> element
  const css = treeCss(payload.blocks ?? [], breakpoints).replace(/</g, '\\3c ');
  return (css ? `<style data-lpb-styles="">${css}</style>` : '') + renderToString(page, slot);
}

/**
 * True when a mount element already holds prerendered markup, so a client
 * should hydrate it rather than replace it. Whitespace and comments alone do
 * not count.
 */
export function isPrerendered(element: Element | null | undefined): boolean {
  if (!element) return false;
  return Array.from(element.childNodes).some((node) => node.nodeType === 1 || (node.nodeType === 3 && (node.textContent ?? '').trim() !== ''));
}
