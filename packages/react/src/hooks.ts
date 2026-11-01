import { useEffect, useState } from 'react';
import { LpbClient, readEmbeddedPayload, type PagePayload } from '@andmarruda/lpb-core';

export type PageState = { status: 'loading' | 'ready' | 'not-found' | 'error'; payload: PagePayload | null; error?: unknown };

/**
 * The payload of a page for the view flow (embedded by @lpbPayload) or
 * fetched from the delivery API for external frontends.
 */
export function usePagePayload(source: { slug: string; client?: LpbClient } | { embedded: true }): PageState {
  const embedded = 'embedded' in source ? readEmbeddedPayload() : null;
  const [state, setState] = useState<PageState>(() => (embedded ? { status: 'ready', payload: embedded } : { status: 'loading', payload: null }));
  const slug = 'slug' in source ? source.slug : null;
  const client = 'client' in source ? source.client : undefined;

  useEffect(() => {
    if (slug === null) {
      if (!embedded) setState({ status: 'not-found', payload: null });
      return;
    }
    let active = true;
    setState({ status: 'loading', payload: null });
    (client ?? new LpbClient()).page(slug)
      .then((payload) => active && setState(payload ? { status: 'ready', payload } : { status: 'not-found', payload: null }))
      .catch((error) => active && setState({ status: 'error', payload: null, error }));
    return () => { active = false; };
  }, [slug, client]);

  return state;
}
