import { LpbClient, readEmbeddedPayload, type PagePayload } from '@andmarruda/lpb-core';

/**
 * The payload embedded by @lpbPayload (view flow), or fetched by slug from
 * the delivery API (e.g. in a SvelteKit load function, with its fetch).
 */
export async function loadPagePayload(source: { embedded: true } | { slug: string; client?: LpbClient; fetch?: typeof fetch; baseUrl?: string }): Promise<PagePayload | null> {
  if ('embedded' in source) return readEmbeddedPayload();
  const client = source.client ?? new LpbClient({ fetch: source.fetch, baseUrl: source.baseUrl });
  return client.page(source.slug);
}
