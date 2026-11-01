import type { AttrValue } from '@andmarruda/lpb-core';

export const SVG_NS = 'http://www.w3.org/2000/svg';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

export function isVoid(tag: string): boolean {
  return VOID.has(tag);
}

/** Attributes for svelte:element: false and nullish values are left out. */
export function toAttrs(attrs: Record<string, AttrValue>): Record<string, string | number | true> {
  const out: Record<string, string | number | true> = {};
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    out[name] = value;
  }
  return out;
}
