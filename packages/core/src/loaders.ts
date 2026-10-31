import type { PagePayload } from './types.js';

/**
 * The payload embedded by @lpbPayload (view flow), or null.
 */
export function readEmbeddedPayload(doc: Document | undefined = typeof document === 'undefined' ? undefined : document, id = 'lpb-page'): PagePayload | null {
  const script = doc?.getElementById(id);
  if (!script?.textContent) return null;
  try {
    return JSON.parse(script.textContent) as PagePayload;
  } catch {
    return null;
  }
}
