import { NETWORK_LABELS, icon, networkIcon } from '../icons.js';
import { safeUrl, sanitizeHtml } from '../sanitize.js';
import { cx, h, rawHtml, type VNode } from '../vnode.js';
import { mediaAlt, type WidgetContext, type WidgetRenderer } from './context.js';

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div', 'span']);
const tagOf = (tag: unknown, fallback = 'h2') => (typeof tag === 'string' && HEADING_TAGS.has(tag) ? tag : fallback);
const align = (value: unknown) => (typeof value === 'string' ? `lpb-align-${value}` : null);

export const heading: WidgetRenderer = (c, ctx) => {
  const link = ctx.link(c.link);
  const content = link.href ? h('a', link, c.text) : c.text;
  return h(tagOf(c.tag), { class: cx('lpb-heading', align(c.align)) }, content);
};

export const text: WidgetRenderer = (c, ctx) => ctx.richText(c.content);

export const image: WidgetRenderer = (c, ctx) => {
  const media = ctx.media(c.image);
  if (!media?.url) return null;
  const img = ctx.img(media, { alt: mediaAlt(media, c.alt) }, { priority: c.priority, sizes: c.sizes });
  const link = ctx.link(c.link);
  return h('figure', { class: 'lpb-image' }, link.href ? h('a', link, img) : img, c.caption ? h('figcaption', null, c.caption) : null);
};

export const button: WidgetRenderer = (c, ctx) => {
  const link = ctx.link(c.link);
  const glyph = icon(c.icon);
  const className = cx('lpb-button', `lpb-button--${c.variant ?? 'primary'}`, `lpb-button--${c.size ?? 'md'}`, c.full_width && 'lpb-button--block');
  const children = c.icon_position === 'after' ? [h('span', null, c.text), glyph] : [glyph, h('span', null, c.text)];
  return link.href ? h('a', { ...link, class: className }, children) : h('button', { type: 'button', class: className }, children);
};

export const divider: WidgetRenderer = (c) => {
  const style = { style: `border-top-style:${c.style ?? 'solid'};border-top-width:${Number(c.weight ?? 1)}px` };
  if (!c.text) return h('hr', { class: 'lpb-divider', ...style });
  return h('div', { class: 'lpb-divider lpb-divider--text', role: 'separator' }, h('span', { class: 'lpb-divider__line', ...style }), h('span', { class: 'lpb-divider__text' }, c.text), h('span', { class: 'lpb-divider__line', ...style }));
};

export const spacer: WidgetRenderer = (c) => h('div', { class: 'lpb-spacer', style: `height:${Math.max(0, Number(c.height ?? 40))}px`, 'aria-hidden': 'true' });

export const iconWidget: WidgetRenderer = (c, ctx) => {
  const size = Number(c.size ?? 48);
  const glyph = h('span', { class: cx('lpb-icon-view', `lpb-icon-view--${c.view ?? 'default'}`, `lpb-icon-view--${c.shape ?? 'circle'}`), style: `font-size:${size}px` }, icon(c.icon));
  const link = ctx.link(c.link);
  return link.href ? h('a', { ...link, class: 'lpb-icon-link' }, glyph) : glyph;
};

const RATIOS: Record<string, string> = { '16:9': '16 / 9', '4:3': '4 / 3', '1:1': '1 / 1', '9:16': '9 / 16', '21:9': '21 / 9' };

export function videoEmbedUrl(source: string, url: string, c: { autoplay?: boolean; muted?: boolean; loop?: boolean; controls?: boolean }): string | null {
  const params = new URLSearchParams();
  if (c.autoplay) params.set('autoplay', '1');
  if (c.muted) params.set(source === 'vimeo' ? 'muted' : 'mute', '1');
  if (c.loop) params.set('loop', '1');
  if (c.controls === false) params.set('controls', '0');
  if (source === 'youtube') {
    const id = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{6,})/)?.[1];
    if (!id) return null;
    if (c.loop) params.set('playlist', id);
    return `https://www.youtube-nocookie.com/embed/${id}${params.size ? `?${params}` : ''}`;
  }
  if (source === 'vimeo') {
    const id = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}${params.size ? `?${params}` : ''}` : null;
  }
  return null;
}

export const video: WidgetRenderer = (c, ctx) => {
  const ratio = RATIOS[c.aspect_ratio ?? '16:9'] ?? '16 / 9';
  if (c.source === 'file') {
    const file = ctx.media(c.file);
    if (!file?.url) return null;
    const poster = ctx.media(c.poster);
    return h('div', { class: 'lpb-video', style: `aspect-ratio:${ratio}` },
      h('video', { src: file.url, poster: poster?.url ?? undefined, autoplay: !!c.autoplay, muted: !!c.muted, loop: !!c.loop, controls: c.controls !== false, playsinline: true, preload: 'metadata' }));
  }
  const src = videoEmbedUrl(c.source ?? 'youtube', String(c.url ?? ''), c);
  if (!src) return null;
  return h('div', { class: 'lpb-video', style: `aspect-ratio:${ratio}` },
    h('iframe', { src, title: 'Video', loading: 'lazy', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, frameborder: '0' }));
};

export const audio: WidgetRenderer = (c, ctx) => {
  const src = ctx.media(c.file)?.url ?? safeUrl(c.url);
  if (!src) return null;
  return h('figure', { class: 'lpb-audio' }, c.title ? h('figcaption', null, c.title) : null, h('audio', { src, controls: true, autoplay: !!c.autoplay, loop: !!c.loop, preload: 'metadata' }));
};

/** Raw HTML is the one widget rendered without sanitising: only trusted editors should get it. */
export const html: WidgetRenderer = (c) => rawHtml('div', { class: 'lpb-html' }, String(c.code ?? ''));

export const map: WidgetRenderer = (c) => {
  const src = `https://maps.google.com/maps?q=${encodeURIComponent(String(c.address ?? ''))}&z=${Number(c.zoom ?? 14)}&output=embed`;
  return h('div', { class: 'lpb-map' }, h('iframe', { src, title: String(c.address ?? 'Map'), loading: 'lazy', style: `height:${Number(c.height ?? 300)}px`, frameborder: '0', referrerpolicy: 'no-referrer-when-downgrade' }));
};

export const alert: WidgetRenderer = (c, ctx) =>
  h('div', { class: cx('lpb-alert', `lpb-alert--${c.type ?? 'info'}`), role: c.type === 'danger' || c.type === 'warning' ? 'alert' : 'status', 'data-lpb': c.dismissible ? 'dismiss' : undefined },
    h('div', { class: 'lpb-alert__body' }, h('strong', { class: 'lpb-alert__title' }, c.title), ctx.richText(c.description, 'div', 'lpb-alert__description')),
    c.dismissible ? h('button', { type: 'button', class: 'lpb-alert__close', 'aria-label': 'Close', 'data-lpb-dismiss': '' }, icon('x')) : null);

export function stars(rating: number, scale: number): VNode {
  const value = Math.max(0, Math.min(scale, rating));
  return h('span', { class: 'lpb-stars', role: 'img', 'aria-label': `${value} / ${scale}`, style: `--lpb-stars:${(value / scale) * 100}%` },
    h('span', { class: 'lpb-stars__track', 'aria-hidden': 'true' }, '★'.repeat(scale)),
    h('span', { class: 'lpb-stars__fill', 'aria-hidden': 'true' }, '★'.repeat(scale)));
}

export const starRating: WidgetRenderer = (c) =>
  h('div', { class: 'lpb-star-rating' }, c.title ? h('span', { class: 'lpb-star-rating__title' }, c.title) : null, stars(Number(c.rating ?? 0), Number(c.scale ?? 5)));

/** A counter value: one decimal at most, grouped when `separator`, in the page's language when `locale` is given. */
export function formatNumber(value: number, separator: boolean, locale?: string): string {
  if (locale) {
    try {
      const digits = Number.isInteger(value) ? 0 : 1;
      return new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: separator }).format(value);
    } catch {
      // An unknown tag falls back to the plain format
    }
  }
  const fixed = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return separator ? fixed.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : fixed;
}

export const counter: WidgetRenderer = (c, ctx) =>
  h('div', { class: 'lpb-counter', 'data-lpb': 'counter', 'data-start': Number(c.start ?? 0), 'data-end': Number(c.end ?? 0), 'data-duration': Number(c.duration ?? 2000), 'data-separator': c.thousand_separator === false ? '0' : '1', 'data-locale': ctx.options.locale },
    h('span', { class: 'lpb-counter__number' }, c.prefix ?? '', h('span', { 'data-lpb-value': '' }, formatNumber(Number(c.end ?? 0), c.thousand_separator !== false, ctx.options.locale)), c.suffix ?? ''),
    c.title ? h('span', { class: 'lpb-counter__title' }, c.title) : null);

export const progressBar: WidgetRenderer = (c) => {
  const percent = Math.max(0, Math.min(100, Number(c.percent ?? 0)));
  return h('div', { class: cx('lpb-progress', `lpb-progress--${c.type ?? 'info'}`) },
    c.title ? h('span', { class: 'lpb-progress__title' }, c.title) : null,
    h('div', { class: 'lpb-progress__track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent, 'aria-label': c.title ?? undefined },
      h('div', { class: 'lpb-progress__bar', style: `width:${percent}%` },
        c.inner_text ? h('span', { class: 'lpb-progress__text' }, c.inner_text) : null,
        c.show_percent !== false ? h('span', { class: 'lpb-progress__percent' }, `${percent}%`) : null)));
};

/** With a link, the title's link stretches over the whole card (ADR 26); it stays the one link in the accessibility tree. */
function box(kind: string, visual: VNode | null, c: any, ctx: WidgetContext): VNode {
  const link = ctx.link(c.link);
  const title = link.href ? h('a', link, c.title) : c.title;
  return h('div', { class: cx(`lpb-${kind}`, `lpb-box`, `lpb-box--${c.position ?? 'top'}`, !!link.href && 'lpb-box--link') },
    visual ? h('div', { class: 'lpb-box__visual' }, visual) : null,
    h('div', { class: 'lpb-box__content' }, h('h3', { class: 'lpb-box__title' }, title), ctx.richText(c.description, 'div', 'lpb-box__description')));
}

export const iconBox: WidgetRenderer = (c, ctx) => box('icon-box', icon(c.icon), c, ctx);

export const imageBox: WidgetRenderer = (c, ctx) => {
  const media = ctx.media(c.image);
  return box('image-box', media?.url ? ctx.img(media, { alt: mediaAlt(media) }, { priority: c.priority, sizes: c.sizes }) : null, c, ctx);
};

export const iconList: WidgetRenderer = (c, ctx) =>
  h('ul', { class: cx('lpb-icon-list', `lpb-icon-list--${c.layout ?? 'vertical'}`) },
    (c.items ?? []).map((item: any) => {
      const link = ctx.link(item.link);
      const content = [icon(item.icon), h('span', null, item.text)];
      return h('li', null, link.href ? h('a', link, content) : content);
    }));

export const testimonial: WidgetRenderer = (c, ctx) => {
  const photo = ctx.media(c.image);
  return h('figure', { class: 'lpb-testimonial' },
    ctx.richText(c.content, 'blockquote', 'lpb-testimonial__content'),
    c.rating !== undefined ? stars(Number(c.rating), 5) : null,
    h('figcaption', { class: 'lpb-testimonial__author' },
      photo?.url ? ctx.img(photo, { alt: c.name ?? '', class: 'lpb-testimonial__photo' }, { priority: c.priority, sizes: c.sizes, defaultSizes: '48px', lcp: false }) : null,
      h('span', null, c.name ? h('strong', null, c.name) : null, c.role ? h('span', { class: 'lpb-testimonial__role' }, c.role) : null)));
};

export const tabs: WidgetRenderer = (c, ctx) => {
  const items: any[] = c.items ?? [];
  const active = Math.min(Math.max(0, Number(c.active ?? 0)), Math.max(0, items.length - 1));
  return h('div', { class: cx('lpb-tabs', `lpb-tabs--${c.orientation ?? 'horizontal'}`), 'data-lpb': 'tabs' },
    h('div', { class: 'lpb-tabs__list', role: 'tablist', 'aria-orientation': c.orientation === 'vertical' ? 'vertical' : 'horizontal' },
      items.map((item, i) => h('button', { type: 'button', role: 'tab', class: 'lpb-tabs__tab', id: ctx.uid(`tab-${i}`), 'aria-controls': ctx.uid(`panel-${i}`), 'aria-selected': i === active ? 'true' : 'false', tabindex: i === active ? 0 : -1 }, item.title))),
    items.map((item, i) => h('div', { role: 'tabpanel', class: 'lpb-tabs__panel', id: ctx.uid(`panel-${i}`), 'aria-labelledby': ctx.uid(`tab-${i}`), hidden: i !== active }, ctx.richText(item.content))));
};

/** Native <details>: works without JavaScript; the behaviour closes siblings unless multiple. */
export const accordion: WidgetRenderer = (c, ctx) =>
  h('div', { class: 'lpb-accordion', 'data-lpb': c.multiple ? undefined : 'accordion' },
    (c.items ?? []).map((item: any, i: number) => h('details', { class: 'lpb-accordion__item', open: i === 0 && c.first_open !== false },
      h('summary', { class: 'lpb-accordion__title' }, item.title, icon('chevron-down')),
      ctx.richText(item.content, 'div', 'lpb-accordion__content lpb-rich-text'))));

/**
 * One icon per network from the built-in set (ADR 26), a generic link icon
 * for any other; `size` is the icon size and each link is a target of at
 * least 44 px. The network's name is the link's accessible name.
 */
export const socialIcons: WidgetRenderer = (c) => {
  const size = Math.max(12, Math.min(120, Math.round(Number(c.size ?? 24)) || 24));
  return h('ul', { class: cx('lpb-social', `lpb-social--${c.shape ?? 'rounded'}`), style: `--lpb-social-size:${size}px` },
    (c.items ?? []).map((item: any) => {
      const network = String(item?.network ?? '').replace(/[^a-z0-9-]/gi, '');
      const href = network === 'email' && !String(item.url).startsWith('mailto:') ? `mailto:${item.url}` : safeUrl(item.url);
      const label = NETWORK_LABELS[network] ?? (network || 'Link');
      return h('li', null, h('a', { href, target: network === 'email' ? undefined : '_blank', rel: 'noopener noreferrer', class: `lpb-social__link lpb-social--${network}`, 'aria-label': label, title: label }, icon(networkIcon(network))));
    }));
};

export const anchor: WidgetRenderer = (c) => h('span', { id: c.id, class: 'lpb-anchor', 'aria-hidden': 'true' });

export const blockquote: WidgetRenderer = (c, ctx) =>
  h('figure', { class: 'lpb-blockquote' },
    rawHtml('blockquote', { cite: safeUrl(c.cite) }, sanitizeHtml(String(c.content ?? ''))),
    c.author ? h('figcaption', null, '— ', safeUrl(c.cite) ? h('a', { href: safeUrl(c.cite), rel: 'noopener noreferrer', target: '_blank' }, c.author) : c.author) : null);

export const codeHighlight: WidgetRenderer = (c) =>
  h('pre', { class: cx('lpb-code', c.line_numbers && 'line-numbers'), 'data-language': c.language ?? 'plaintext' },
    h('code', { class: `language-${String(c.language ?? 'plaintext').replace(/[^a-z0-9+#-]/gi, '')}` }, String(c.code ?? '')));
