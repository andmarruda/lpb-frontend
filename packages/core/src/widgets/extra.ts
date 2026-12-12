import { icon } from '../icons.js';
import { safeUrl } from '../sanitize.js';
import { cx, h } from '../vnode.js';
import { accordion, videoEmbedUrl } from './basic.js';
import { mediaAlt, vw, type WidgetRenderer } from './context.js';
import { carousel } from './media.js';

/** Like the accordion, but items open independently. */
export const toggle: WidgetRenderer = (c, ctx) => {
  const node = accordion({ ...c, multiple: true, first_open: c.first_open === true }, ctx);
  if (node && !Array.isArray(node) && node.kind === 'element') node.attrs.class = 'lpb-accordion lpb-toggle';
  return node;
};

const PATHS: Record<string, { d: string; viewBox: string }> = {
  wave: { d: 'M0,60 C100,0 200,120 300,60 S500,0 600,60', viewBox: '0 0 600 120' },
  arc: { d: 'M20,140 A280,280 0 0,1 580,140', viewBox: '0 0 600 160' },
  circle: { d: 'M150,150 m-120,0 a120,120 0 1,1 240,0 a120,120 0 1,1 -240,0', viewBox: '0 0 300 300' },
  line: { d: 'M0,40 L600,40', viewBox: '0 0 600 80' },
};

export const textPath: WidgetRenderer = (c, ctx) => {
  const shape = PATHS[c.shape] ?? PATHS.wave;
  const id = ctx.uid('path');
  const link = ctx.link(c.link);
  const label = h('textPath', { href: `#${id}`, startOffset: '0' }, c.text);
  // Without font_size the text takes the wrapper's size (24px by default), so a node's font-size applies (ADR 26)
  const size = Number(c.font_size);
  return h('svg', { class: 'lpb-text-path', viewBox: shape.viewBox, role: 'img', 'aria-label': c.text, style: Number.isFinite(size) && size > 0 ? `font-size:${size}px` : undefined },
    h('path', { id, d: shape.d, fill: 'none' }),
    h('text', null, link.href ? h('a', { href: link.href, target: link.target }, label) : label));
};

/** The first video plays in the stage; the behaviour swaps the stage when a list item is chosen. */
export const videoPlaylist: WidgetRenderer = (c, ctx) => {
  const videos: any[] = (c.videos ?? []).map((video: any) => ({
    ...video,
    src: video.source === 'file' ? ctx.media(video.file)?.url ?? null : videoEmbedUrl(video.source, String(video.url ?? ''), {}),
    thumbnailMedia: ctx.media(video.thumbnail),
    thumbnail: ctx.media(video.thumbnail)?.url ?? null,
  }));
  const first = videos.find((video) => video.src);
  return h('div', { class: 'lpb-playlist', 'data-lpb': 'playlist' },
    h('div', { class: 'lpb-playlist__stage lpb-video', style: 'aspect-ratio:16 / 9' },
      first ? (first.source === 'file'
        ? h('video', { src: first.src, controls: true, preload: 'metadata', playsinline: true })
        : h('iframe', { src: first.src, title: first.title, loading: 'lazy', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, frameborder: '0' })) : null),
    h('div', { class: 'lpb-playlist__list' },
      c.title ? h('p', { class: 'lpb-playlist__title' }, c.title) : null,
      h('ol', null, videos.map((video, i) => h('li', null,
        h('button', { type: 'button', class: 'lpb-playlist__item', 'aria-current': video === first ? 'true' : undefined, disabled: !video.src, 'data-src': video.src ?? undefined, 'data-kind': video.source === 'file' ? 'file' : 'embed', 'data-title': video.title },
          video.thumbnail ? ctx.img(video.thumbnailMedia, { alt: '' }, { defaultSizes: '64px', lcp: false }) : h('span', { class: 'lpb-playlist__number' }, i + 1),
          h('span', { class: 'lpb-playlist__label' }, video.title),
          video.duration ? h('span', { class: 'lpb-playlist__duration' }, video.duration) : null))))));
};

export const mediaCarousel: WidgetRenderer = (c, ctx) =>
  carousel((c.slides ?? []).map((slide: any, i: number) => {
    if (slide.type === 'video') {
      const src = slide.video_url ? (videoEmbedUrl(/vimeo/.test(slide.video_url) ? 'vimeo' : 'youtube', String(slide.video_url), {})) : null;
      return h('figure', null, src ? h('div', { class: 'lpb-video', style: 'aspect-ratio:16 / 9' }, h('iframe', { src, title: slide.caption ?? 'Video', loading: 'lazy', allow: 'encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, frameborder: '0' })) : null, slide.caption ? h('figcaption', null, slide.caption) : null);
    }
    const media = ctx.media(slide.image);
    const view = Math.max(1, Math.round(Number(c.per_view ?? 3)) || 3);
    return h('figure', null, media?.url ? ctx.img(media, { alt: mediaAlt(media) }, { defaultSizes: vw(100 / view), deferred: i >= view }) : null, slide.caption ? h('figcaption', null, slide.caption) : null);
  }), c, ctx, 'lpb-media-carousel', { per_view: 3, autoplay: false, interval: 5000 });

export const progressTracker: WidgetRenderer = (c) =>
  c.type === 'circular'
    ? h('div', { class: cx('lpb-progress-tracker', 'lpb-progress-tracker--circular', `lpb-progress-tracker--${c.position ?? 'top'}`), 'data-lpb': 'reading', role: 'progressbar', 'aria-label': 'Reading progress', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 },
      h('svg', { viewBox: '0 0 36 36', width: 48, height: 48, 'aria-hidden': 'true' },
        h('circle', { cx: 18, cy: 18, r: 16, fill: 'none', 'stroke-width': 3, class: 'lpb-progress-tracker__track' }),
        h('circle', { cx: 18, cy: 18, r: 16, fill: 'none', 'stroke-width': 3, class: 'lpb-progress-tracker__bar', pathLength: 100, 'stroke-dasharray': '100', 'stroke-dashoffset': '100' })),
      c.show_percent ? h('span', { class: 'lpb-progress-tracker__percent' }, '0%') : null)
    : h('div', { class: cx('lpb-progress-tracker', 'lpb-progress-tracker--horizontal', `lpb-progress-tracker--${c.position ?? 'top'}`), 'data-lpb': 'reading', role: 'progressbar', 'aria-label': 'Reading progress', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 },
      h('div', { class: 'lpb-progress-tracker__bar', style: 'width:0%' }, c.show_percent ? h('span', { class: 'lpb-progress-tracker__percent' }, '0%') : null));

export const searchForm: WidgetRenderer = (c, ctx) => {
  const param = typeof c.param === 'string' && /^[A-Za-z][A-Za-z0-9_]*$/.test(c.param) ? c.param : 'q';
  return h('form', { class: 'lpb-search', role: 'search', action: safeUrl(c.action) ?? '/search', method: 'get' },
    h('label', { class: 'lpb-visually-hidden', for: ctx.uid('q') }, c.placeholder ?? 'Search'),
    h('input', { id: ctx.uid('q'), type: 'search', name: param, placeholder: c.placeholder ?? 'Search…', class: 'lpb-form__control', autocomplete: 'off' }),
    h('button', { type: 'submit', class: 'lpb-button lpb-button--primary lpb-button--md', 'aria-label': c.button_text ? undefined : 'Search' }, c.button_text ? c.button_text : icon('search')));
};

export const authorBox: WidgetRenderer = (c, ctx) => {
  const photo = ctx.media(c.image);
  const link = ctx.link(c.link);
  return h('div', { class: 'lpb-author' },
    photo?.url ? ctx.img(photo, { class: 'lpb-author__photo', alt: c.name ?? '' }, { defaultSizes: '80px', lcp: false }) : null,
    h('div', { class: 'lpb-author__body' },
      h('p', { class: 'lpb-author__name' }, c.name),
      c.role ? h('p', { class: 'lpb-author__role' }, c.role) : null,
      ctx.richText(c.bio, 'div', 'lpb-author__bio lpb-rich-text'),
      link.href ? h('a', { ...link, class: 'lpb-author__link' }, c.link_text ?? 'More') : null));
};

/** A native <dialog> opened by the button (the behaviour wires it up). */
export const offCanvas: WidgetRenderer = (c, ctx) =>
  h('div', { class: 'lpb-off-canvas', 'data-lpb': 'off-canvas' },
    h('button', { type: 'button', class: 'lpb-button lpb-button--outline lpb-button--md', 'aria-haspopup': 'dialog', 'aria-controls': ctx.uid('panel'), 'data-lpb-open': '' }, icon('menu'), h('span', null, c.trigger_text ?? 'Open')),
    h('dialog', { id: ctx.uid('panel'), class: cx('lpb-off-canvas__panel', `lpb-off-canvas__panel--${c.position === 'left' ? 'left' : 'right'}`), 'aria-label': c.title ?? c.trigger_text ?? 'Panel' },
      h('div', { class: 'lpb-off-canvas__header' }, c.title ? h('p', { class: 'lpb-off-canvas__title' }, c.title) : null,
        h('button', { type: 'button', class: 'lpb-off-canvas__close', 'aria-label': 'Close', 'data-lpb-close': '' }, icon('x'))),
      ctx.richText(c.content, 'div', 'lpb-off-canvas__content lpb-rich-text')));
