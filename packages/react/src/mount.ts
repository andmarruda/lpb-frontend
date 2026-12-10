import { createElement } from 'react';
import { createRoot, hydrateRoot, type Root, type RootOptions } from 'react-dom/client';
import { isPrerendered } from '@andmarruda/lpb-core';
import { LpbPage, type LpbPageProps } from './LpbPage.js';

/**
 * Mounts `<LpbPage>` on an element. When the element already holds the
 * prerendered page (ADR 23, `prerender` from `@andmarruda/lpb-react/server`)
 * it is hydrated, otherwise rendered. Pass the same props the page was
 * prerendered with, so the markup matches. Behaviours attach once, after
 * hydration.
 */
export function mountPage(element: Element, props: LpbPageProps, options?: RootOptions): Root {
  const page = createElement(LpbPage, props);
  if (isPrerendered(element)) return hydrateRoot(element, page, options);
  const root = createRoot(element, options);
  root.render(page);
  return root;
}
