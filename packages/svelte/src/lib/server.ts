/**
 * Server rendering of a page with Svelte (ADR 23). A separate entry,
 * `@andmarruda/lpb-svelte/server`; import it from server code, where
 * .svelte files are compiled for the server (SvelteKit, Vite SSR).
 */
import { render } from 'svelte/server';
import LpbPage from './LpbPage.svelte';
import type { LpbPageProps } from './mount.js';

export type PrerenderProps = Omit<LpbPageProps, 'payload'>;

/**
 * HTML of `LpbPage` for the page's `#lpb-app` element, rendered with
 * svelte/server: built-in widgets and the application's Svelte widget
 * components. Hydrate it with `mountPage` and the same props.
 */
export function prerender(payload: LpbPageProps['payload'], props: PrerenderProps = {}): string {
  if (!payload) return '';
  // Svelte writes an empty-children marker (<!---->) in every element; in an
  // <iframe> it would be raw text, not a comment, so it is left out there
  return render(LpbPage, { props: { ...props, payload } }).body.replace(/(<iframe\b[^>]*>)<!---->(<\/iframe>)/g, '$1$2');
}
