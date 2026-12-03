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
import type { Breakpoints } from '../types.js';
import { cx, h } from '../vnode.js';
import { mediaAlt, type WidgetRenderer } from './context.js';
import { placementCss, placementRules, type PlacementRule } from './placement.js';
import { colorValue, dimension, isImage, pick } from './shared.js';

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
  const rules: PlacementRule[] = [];
  steps.forEach((step, i) => {
    rules.push(...placementRules(`${selector} .lpb-scrolly__step[data-step="${i}"]`, step?.placements, breakpoints, 'lpb-scrolly'));
  });
  return placementCss(rules);
}
