import { hydrate, mount, type ComponentProps } from 'svelte';
import { isPrerendered } from '@andmarruda/lpb-core';
import LpbPage from './LpbPage.svelte';

export type LpbPageProps = ComponentProps<typeof LpbPage>;

/**
 * Mounts `LpbPage` on an element. When the element already holds the
 * prerendered page (ADR 23, `prerender` from `@andmarruda/lpb-svelte/server`)
 * it is hydrated, otherwise mounted. Unmount the result with svelte's
 * `unmount`.
 */
export function mountPage(element: Element, props: LpbPageProps): Record<string, any> {
  if (isPrerendered(element)) return hydrate(LpbPage, { target: element, props });
  // Whitespace or comments left in the element would stay before the page
  element.replaceChildren();
  return mount(LpbPage, { target: element, props });
}
