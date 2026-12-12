import { icon } from '../icons.js';
import { cx, h, type VNode } from '../vnode.js';
import { stars } from './basic.js';
import { mediaAlt, vw, type WidgetContext, type WidgetRenderer } from './context.js';

export const gallery: WidgetRenderer = (c, ctx) => {
  const columns = Math.max(1, Math.min(10, Math.round(Number(c.columns ?? 3)) || 3));
  // Phones show at most two columns
  const sizes = `(max-width: 767px) ${vw(100 / Math.min(columns, 2))}, ${vw(100 / columns)}`;
  return h('div', { class: 'lpb-gallery', style: `--lpb-columns:${columns}`, 'data-lpb': c.lightbox !== false ? 'lightbox' : undefined },
    (c.images ?? []).map((item: any) => {
      const media = ctx.media(item.image);
      if (!media?.url) return null;
      const img = ctx.img(media, { alt: mediaAlt(media, item.alt) }, { priority: c.priority, sizes: c.sizes, defaultSizes: sizes });
      return h('figure', { class: 'lpb-gallery__item' }, c.lightbox !== false ? h('a', { href: media.url, 'data-lpb-lightbox': '' }, img) : img, item.caption ? h('figcaption', null, item.caption) : null);
    }));
};

/**
 * Scroll-snap track; the behaviour adds autoplay, arrows and dots state.
 * `defaults` are the widget's schema defaults (per_view, autoplay, interval).
 */
export function carousel(slides: VNode[], c: any, ctx: WidgetContext, extraClass?: string, defaults: { per_view?: number; autoplay?: boolean; interval?: number } = {}): VNode {
  const perView = Math.max(1, Number(c.per_view ?? defaults.per_view ?? 1));
  const autoplay = c.autoplay ?? defaults.autoplay ?? false;
  return h('div', {
    class: cx('lpb-carousel', extraClass), style: `--lpb-per-view:${perView}`, 'data-lpb': 'carousel', 'aria-roledescription': 'carousel',
    'data-autoplay': autoplay ? '1' : undefined, 'data-interval': Number(c.interval ?? defaults.interval ?? 5000),
  },
    h('div', { class: 'lpb-carousel__track', id: ctx.uid('track'), tabindex: 0 },
      slides.map((slide, i) => h('div', { class: 'lpb-carousel__slide', role: 'group', 'aria-roledescription': 'slide', 'aria-label': `${i + 1} / ${slides.length}` }, slide))),
    c.arrows !== false && slides.length > 1 ? [
      h('button', { type: 'button', class: 'lpb-carousel__arrow lpb-carousel__arrow--prev', 'aria-label': 'Previous', 'aria-controls': ctx.uid('track'), 'data-lpb-prev': '' }, icon('chevron-left')),
      h('button', { type: 'button', class: 'lpb-carousel__arrow lpb-carousel__arrow--next', 'aria-label': 'Next', 'aria-controls': ctx.uid('track'), 'data-lpb-next': '' }, icon('chevron-right')),
    ] : null,
    c.dots !== false && slides.length > 1 ? h('div', { class: 'lpb-carousel__dots' },
      slides.map((_, i) => h('button', { type: 'button', class: 'lpb-carousel__dot', 'aria-label': `Go to slide ${i + 1}`, 'aria-current': i === 0 ? 'true' : undefined, 'data-lpb-goto': i }))) : null);
}

/** Slides past the first view are lazy, even in the first block. */
const perView = (c: any, fallback: number) => Math.max(1, Math.round(Number(c.per_view ?? fallback)) || fallback);

export const imageCarousel: WidgetRenderer = (c, ctx) =>
  carousel((c.slides ?? []).map((slide: any, i: number) => {
    const media = ctx.media(slide.image);
    if (!media?.url) return h('div', { class: 'lpb-carousel__empty' });
    const view = perView(c, 1);
    const img = ctx.img(media, { alt: mediaAlt(media, slide.alt) }, { priority: c.priority, sizes: c.sizes, defaultSizes: vw(100 / view), deferred: i >= view });
    const link = ctx.link(slide.link);
    return h('figure', null, link.href ? h('a', link, img) : img, slide.caption ? h('figcaption', null, slide.caption) : null);
  }), c, ctx, 'lpb-image-carousel', { per_view: 1, autoplay: false, interval: 5000 });

export const slides: WidgetRenderer = (c, ctx) =>
  h('div', { class: 'lpb-slides', style: `--lpb-slides-height:${Number(c.height ?? 400)}px` },
    carousel((c.slides ?? []).map((slide: any) => {
      const background = ctx.media(slide.background)?.url;
      const color = typeof slide.background_color === 'string' && /^[#a-z0-9(),.%\s-]+$/i.test(slide.background_color) ? slide.background_color : undefined;
      const style = [color && `background-color:${color}`, background && `background-image:url("${encodeURI(background)}")`].filter(Boolean).join(';');
      const link = ctx.link(slide.link);
      return h('div', { class: 'lpb-slides__slide', style: style || undefined },
        h('div', { class: 'lpb-slides__content' },
          slide.heading ? h('h2', { class: 'lpb-slides__heading' }, slide.heading) : null,
          slide.description ? h('p', { class: 'lpb-slides__description' }, slide.description) : null,
          slide.button_text ? h(link.href ? 'a' : 'span', { ...link, class: 'lpb-button lpb-button--primary lpb-button--md' }, slide.button_text) : null));
    }), { ...c, per_view: 1 }, ctx, undefined, { autoplay: true, interval: 5000 }));

export const testimonialCarousel: WidgetRenderer = (c, ctx) =>
  carousel((c.items ?? []).map((item: any) => {
    const photo = ctx.media(item.image);
    return h('figure', { class: 'lpb-testimonial' },
      h('blockquote', { class: 'lpb-testimonial__content' }, item.content),
      item.rating !== undefined ? stars(Number(item.rating), 5) : null,
      h('figcaption', { class: 'lpb-testimonial__author' },
        photo?.url ? ctx.img(photo, { alt: item.name ?? '', class: 'lpb-testimonial__photo' }, { defaultSizes: '48px', lcp: false }) : null,
        h('span', null, item.name ? h('strong', null, item.name) : null, item.role ? h('span', { class: 'lpb-testimonial__role' }, item.role) : null)));
  }), c, ctx, 'lpb-testimonial-carousel', { per_view: 1, autoplay: true, interval: 6000 });

export const hotspot: WidgetRenderer = (c, ctx) => {
  const media = ctx.media(c.image);
  if (!media?.url) return null;
  return h('div', { class: 'lpb-hotspot' },
    ctx.img(media, { alt: mediaAlt(media) }),
    (c.spots ?? []).map((spot: any, i: number) => h('details', { class: 'lpb-hotspot__spot', style: `left:${clamp(spot.x)}%;top:${clamp(spot.y)}%` },
      h('summary', { class: 'lpb-hotspot__marker', 'aria-label': spot.label ?? `Hotspot ${i + 1}` }, icon('plus')),
      h('div', { class: 'lpb-hotspot__tooltip', role: 'tooltip' }, spot.label ? h('strong', null, spot.label) : null, spot.content ? h('p', null, spot.content) : null))));
};

const clamp = (value: unknown) => Math.max(0, Math.min(100, Number(value ?? 0)));

