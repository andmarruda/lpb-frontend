/**
 * Image placement in a frame, per breakpoint (ADR 14, reused by ADR 15):
 * anchor, offsets, width and fit, emitted as CSS custom properties by
 * treeCss so the same config gives the same CSS in every framework.
 */
import type { Breakpoints } from '../types.js';

const LENGTH = /^-?\d{1,4}(\.\d{1,2})?(px|%|vw|vh|rem)?$/;

export const ANCHORS: Record<string, [string, string]> = {
  'top-left': ['0%', '0%'], top: ['50%', '0%'], 'top-right': ['100%', '0%'],
  left: ['0%', '50%'], center: ['50%', '50%'], right: ['100%', '50%'],
  'bottom-left': ['0%', '100%'], bottom: ['50%', '100%'], 'bottom-right': ['100%', '100%'],
};

/** A placement length; unitless numbers are pixels, invalid values give the fallback. */
export function length(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !LENGTH.test(value)) return fallback;
  return /[a-z%]$/.test(value) ? value : `${value}px`;
}

export interface PlacementRule {
  /** Max width of the breakpoint, or null for the base rule */
  width: number | null;
  css: string;
}

/**
 * Rules of one element's placements: `--{prefix}-ax`, `-ay`, `-ox`, `-oy`,
 * `-w`, `-h` and `-fit` on `selector`.
 */
export function placementRules(selector: string, placements: unknown, breakpoints: Breakpoints, prefix: string): PlacementRule[] {
  const rules: PlacementRule[] = [];
  for (const placement of Array.isArray(placements) ? (placements as any[]) : []) {
    const key = typeof placement?.breakpoint === 'string' && placement.breakpoint !== '' ? placement.breakpoint : null;
    // A breakpoint the site does not have is dropped rather than applied everywhere
    if (key !== null && !Object.prototype.hasOwnProperty.call(breakpoints, key)) continue;
    // A breakpoint without a width (e.g. desktop) is the base, as in style variants
    const width = key === null ? null : (breakpoints[key] ?? null);
    if (width !== null && !Number.isFinite(Number(width))) continue;

    const [x, y] = ANCHORS[placement?.anchor] ?? ANCHORS.center;
    const cover = placement?.fit === 'cover';
    const props = cover
      ? { ax: x, ay: y, ox: '0px', oy: '0px', w: '100%', h: '100%', fit: 'cover' }
      : { ax: x, ay: y, ox: length(placement?.offset_x, '0px'), oy: length(placement?.offset_y, '0px'), w: length(placement?.width, '80%'), h: 'auto', fit: 'contain' };
    const declarations = Object.entries(props).map(([name, value]) => `--${prefix}-${name}:${value}`).join(';');
    rules.push({ width, css: `${selector}{${declarations}}` });
  }
  return rules;
}

/** Base rules first and narrower breakpoints last, like style variants. */
export function placementCss(rules: PlacementRule[]): string {
  return [...rules]
    .sort((a, b) => (a.width === null ? -1 : b.width === null ? 1 : b.width - a.width))
    .map(({ width, css }) => (width === null ? css : `@media (max-width:${width}px){${css}}`))
    .join('');
}
