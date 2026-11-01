import { ref, watchEffect, type Ref } from 'vue';
import { LpbClient, readEmbeddedPayload, type PagePayload } from '@andmarruda/lpb-core';

export type PageStatus = 'loading' | 'ready' | 'not-found' | 'error';

/**
 * The payload embedded by @lpbPayload (view flow), or fetched from the
 * delivery API by slug (external frontends).
 */
export function usePagePayload(source: { slug: Ref<string> | string; client?: LpbClient } | { embedded: true }) {
  const payload = ref<PagePayload | null>(null);
  const status = ref<PageStatus>('loading');
  const error = ref<unknown>(null);

  if ('embedded' in source) {
    payload.value = readEmbeddedPayload();
    status.value = payload.value ? 'ready' : 'not-found';
    return { payload, status, error };
  }

  const client = source.client ?? new LpbClient();
  watchEffect((onCleanup) => {
    let active = true;
    onCleanup(() => { active = false; });
    const slug = typeof source.slug === 'string' ? source.slug : source.slug.value;
    status.value = 'loading';
    client.page(slug)
      .then((result) => { if (!active) return; payload.value = result; status.value = result ? 'ready' : 'not-found'; })
      .catch((e) => { if (!active) return; error.value = e; status.value = 'error'; });
  });
  return { payload, status, error };
}
