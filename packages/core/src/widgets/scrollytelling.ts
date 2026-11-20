/**
 * Scrollytelling (ADR 14): a pinned image that changes at each text step,
 * moving vertically or horizontally.
 *
 * Markup is a plain list of steps (image + text), which is what visitors get
 * without JavaScript. The "scrolly" behaviour sets data-lpb-mode on the
 * widget; the stylesheet then pins the images (vertical) or turns the list
 * into a horizontal track moved by the page's vertical scroll.
 *
 * Image placement depends on breakpoints, so it is emitted by treeCss
 * (scrollytellingCss) and reaches the image through CSS custom properties.
 */
import type { Breakpoints, Media } from '../types.js';
import { cx, h } from '../vnode.js';
import { mediaAlt, type WidgetRenderer } from './context.js';

const LENGTH = /^-?\d{1,4}(\.\d{1,2})?(px|%|vw|vh|rem)?$/;
const TOKEN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COLOR = /^[#a-z0-9(),.%\s/+-]+$/i;

const ANCHORS: Record<string, [string, string]> = {
  'top-left': ['0%', '0%'], top: ['50%', '0%'], 'top-right': ['100%', '0%'],
  left: ['0%', '50%'], center: ['50%', '50%'], right: ['100%', '50%'],
  'bottom-left': ['0%', '100%'], bottom: ['50%', '100%'], 'bottom-right': ['100%', '100%'],
};

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

/** A colour field as a CSS value: a safe colour string or var(--lpb-{token}); undefined otherwise. */
export function colorValue(value: unknown): string | undefined {
  if (value && typeof value === 'object' && '$var' in value) {
    const token = (value as { $var: unknown }).$var;
    return typeof token === 'string' && TOKEN.test(token) ? `var(--lpb-${token})` : undefined;
  }
  if (typeof value !== 'string' || value.length > 40 || !COLOR.test(value) || value.includes('/*')) return undefined;
  return value.trim() || undefined;
}

/** A placement length; unitless numbers are pixels, invalid values give the fallback. */
function length(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !LENGTH.test(value)) return fallback;
  return /[a-z%]$/.test(value) ? value : `${value}px`;
}

function isImage(media: Media | null): media is Media & { url: string } {
  return !!media?.url && (!media.mime_type || media.mime_type.startsWith('image/'));
}

function dimension(value: unknown): number | undefined {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

export const scrollytelling: WidgetRenderer = (c, ctx) => {
  const steps: any[] = Array.isArray(c.steps) ? c.steps : [];
  if (steps.length === 0) return null;

  const direction = pick(c.direction, ['vertical', 'horizontal'] as const, 'vertical');
  const layout = pick(c.layout, ['side', 'overlay'] as const, 'side');
  const side = pick(c.text_side, ['start', 'end'] as const, 'start');
  const transition = pick(c.transition, ['fade', 'slide', 'none'] as const, 'fade');
  const duration = Math.max(0, Math.min(3000, Math.round(Number(c.transition_duration ?? 400)) || 0));
  const background = colorValue(c.background_color);
  const style = [`--lpb-scrolly-steps:${steps.length}`, `--lpb-scrolly-duration:${duration}ms`, background && `--lpb-scrolly-bg:${background}`].filter(Boolean).join(';');

  return h('div', {
    class: cx('lpb-scrolly', `lpb-scrolly--${direction}`, `lpb-scrolly--${layout}`, `lpb-scrolly--text-${side}`, `lpb-scrolly--${transition}`),
    'data-lpb': 'scrolly', 'data-direction': direction, style,
  },
    c.progress ? h('div', { class: 'lpb-scrolly__progress', 'aria-hidden': 'true' }, h('span', { class: 'lpb-scrolly__bar' })) : null,
    h('div', { class: 'lpb-scrolly__viewport' },
      h('div', { class: 'lpb-scrolly__track' },
        steps.map((step, i) => {
          const media = ctx.media(step?.image);
          const color = colorValue(step?.background_color);
          return h('div', {
            class: cx('lpb-scrolly__step', i === 0 && 'is-active'), 'data-step': i,
            style: [`--lpb-scrolly-row:${i + 1}`, color && `--lpb-scrolly-step-bg:${color}`].filter(Boolean).join(';'),
          },
            h('figure', { class: 'lpb-scrolly__media' },
              isImage(media) ? h('img', {
                src: media.url, alt: mediaAlt(media), width: dimension(media.meta?.['width']), height: dimension(media.meta?.['height']),
                loading: i === 0 ? undefined : 'lazy', decoding: 'async',
              }) : null),
            ctx.richText(step?.text, 'div', 'lpb-scrolly__text lpb-rich-text') ?? h('div', { class: 'lpb-scrolly__text', 'aria-hidden': 'true' }));
        }))));
};

/**
 * CSS of the per-step image placements of one scrollytelling instance:
 * custom properties on each step, base rules first and narrower breakpoints
 * last, like style variants.
 */
export function scrollytellingCss(selector: string, config: Record<string, unknown> | undefined, breakpoints: Breakpoints): string {
  const steps = Array.isArray(config?.steps) ? (config!.steps as any[]) : [];
  const rules: Array<{ width: number | null; css: string }> = [];

  steps.forEach((step, i) => {
    const placements: any[] = Array.isArray(step?.placements) ? step.placements : [];
    for (const placement of placements) {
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
      const declarations = Object.entries(props).map(([name, value]) => `--lpb-scrolly-${name}:${value}`).join(';');
      rules.push({ width, css: `${selector} .lpb-scrolly__step[data-step="${i}"]{${declarations}}` });
    }
  });

  rules.sort((a, b) => (a.width === null ? -1 : b.width === null ? 1 : b.width - a.width));
  return rules.map(({ width, css }) => (width === null ? css : `@media (max-width:${width}px){${css}}`)).join('');
}
