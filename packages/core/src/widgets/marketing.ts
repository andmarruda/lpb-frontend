import { NETWORK_LABELS, icon } from '../icons.js';
import { cx, h } from '../vnode.js';
import type { WidgetRenderer } from './context.js';

export const callToAction: WidgetRenderer = (c, ctx) => {
  const image = ctx.media(c.image);
  const background = image?.url;
  const link = ctx.link(c.link);
  return h('div', { class: cx('lpb-cta', `lpb-cta--${c.layout ?? 'cover'}`), style: background && c.layout !== 'classic' ? `background-image:url("${encodeURI(background)}")` : undefined },
    image?.url && c.layout === 'classic' ? ctx.img(image, { class: 'lpb-cta__image', alt: '' }, { priority: c.priority, sizes: c.sizes }) : null,
    h('div', { class: 'lpb-cta__content' },
      h('h2', { class: 'lpb-cta__title' }, c.title),
      ctx.richText(c.description, 'div', 'lpb-cta__description'),
      c.button_text ? h(link.href ? 'a' : 'span', { ...link, class: 'lpb-button lpb-button--primary lpb-button--md' }, c.button_text) : null));
};

export const priceTable: WidgetRenderer = (c, ctx) => {
  const link = ctx.link(c.link);
  return h('div', { class: cx('lpb-price-table', c.ribbon && 'lpb-price-table--ribbon') },
    c.ribbon ? h('span', { class: 'lpb-price-table__ribbon' }, c.ribbon) : null,
    h('div', { class: 'lpb-price-table__header' }, h('h3', { class: 'lpb-price-table__heading' }, c.heading), c.subheading ? h('p', { class: 'lpb-price-table__subheading' }, c.subheading) : null),
    h('div', { class: 'lpb-price-table__price' }, h('span', { class: 'lpb-price-table__currency' }, c.currency ?? '$'), h('span', { class: 'lpb-price-table__amount' }, c.price), c.period ? h('span', { class: 'lpb-price-table__period' }, c.period) : null),
    (c.features ?? []).length ? h('ul', { class: 'lpb-price-table__features' }, (c.features ?? []).map((f: any) =>
      h('li', { class: f.included === false ? 'is-excluded' : 'is-included' }, icon(f.included === false ? 'x' : 'check'), h('span', null, f.text)))) : null,
    c.button_text ? h('div', { class: 'lpb-price-table__footer' }, h(link.href ? 'a' : 'span', { ...link, class: 'lpb-button lpb-button--primary lpb-button--md lpb-button--block' }, c.button_text)) : null);
};

export const priceList: WidgetRenderer = (c, ctx) =>
  h('ul', { class: 'lpb-price-list' }, (c.items ?? []).map((item: any) => {
    const media = ctx.media(item.image);
    const link = ctx.link(item.link);
    return h('li', { class: 'lpb-price-list__item' },
      media?.url ? ctx.img(media, { class: 'lpb-price-list__image', alt: '' }, { defaultSizes: '64px', lcp: false }) : null,
      h('div', { class: 'lpb-price-list__body' },
        h('div', { class: 'lpb-price-list__header' },
          h('span', { class: 'lpb-price-list__title' }, link.href ? h('a', link, item.title) : item.title),
          h('span', { class: 'lpb-price-list__separator', 'aria-hidden': 'true' }),
          h('span', { class: 'lpb-price-list__price' }, item.price)),
        item.description ? h('p', { class: 'lpb-price-list__description' }, item.description) : null));
  }));

export const flipBox: WidgetRenderer = (c, ctx) => {
  const background = ctx.media(c.front_image)?.url;
  const link = ctx.link(c.link);
  return h('div', { class: cx('lpb-flip-box', `lpb-flip-box--${c.effect ?? 'flip'}`, `lpb-flip-box--${c.direction ?? 'horizontal'}`), tabindex: 0 },
    h('div', { class: 'lpb-flip-box__inner' },
      h('div', { class: 'lpb-flip-box__front', style: background ? `background-image:url("${encodeURI(background)}")` : undefined },
        c.front_icon ? h('div', { class: 'lpb-flip-box__icon' }, icon(c.front_icon)) : null,
        h('h3', null, c.front_title), c.front_description ? h('p', null, c.front_description) : null),
      h('div', { class: 'lpb-flip-box__back' },
        c.back_title ? h('h3', null, c.back_title) : null, c.back_description ? h('p', null, c.back_description) : null,
        c.button_text ? h(link.href ? 'a' : 'span', { ...link, class: 'lpb-button lpb-button--outline lpb-button--sm' }, c.button_text) : null)));
};

const UNITS = [['days', 'Days'], ['hours', 'Hours'], ['minutes', 'Minutes'], ['seconds', 'Seconds']] as const;

export const countdown: WidgetRenderer = (c) =>
  h('div', { class: 'lpb-countdown', 'data-lpb': 'countdown', 'data-due': c.due, 'data-expired': c.expired_message ?? '' },
    h('div', { class: 'lpb-countdown__units', role: 'timer', 'aria-live': 'off' },
      UNITS.filter(([unit]) => c[unit] !== false).map(([unit, label]) =>
        h('div', { class: 'lpb-countdown__unit' }, h('span', { class: 'lpb-countdown__value', 'data-unit': unit }, '00'), h('span', { class: 'lpb-countdown__label' }, label)))),
    h('p', { class: 'lpb-countdown__expired', hidden: true }, c.expired_message ?? ''));

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div', 'span']);

export const animatedHeadline: WidgetRenderer = (c) => {
  const words: string[] = (c.rotating ?? []).filter((w: unknown) => typeof w === 'string');
  const tag = typeof c.tag === 'string' && HEADING_TAGS.has(c.tag) ? c.tag : 'h2';
  return h(tag, { class: cx('lpb-animated-headline', `lpb-animated-headline--${c.animation ?? 'typing'}`), 'data-lpb': 'rotate', 'aria-label': [c.before, words[0], c.after].filter(Boolean).join(' ') },
    c.before ? h('span', { class: 'lpb-animated-headline__before', 'aria-hidden': 'true' }, `${c.before} `) : null,
    h('span', { class: 'lpb-animated-headline__words', 'aria-hidden': 'true' },
      words.map((word, i) => h('span', { class: cx('lpb-animated-headline__word', i === 0 && 'is-active') }, word))),
    c.after ? h('span', { class: 'lpb-animated-headline__after', 'aria-hidden': 'true' }, ` ${c.after}`) : null);
};

const SHARE: Record<string, string> = {
  facebook: 'https://www.facebook.com/sharer/sharer.php?u={url}',
  x: 'https://x.com/intent/post?url={url}&text={title}',
  linkedin: 'https://www.linkedin.com/sharing/share-offsite/?url={url}',
  whatsapp: 'https://wa.me/?text={title}%20{url}',
  telegram: 'https://t.me/share/url?url={url}&text={title}',
  pinterest: 'https://pinterest.com/pin/create/button/?url={url}&description={title}',
  reddit: 'https://www.reddit.com/submit?url={url}&title={title}',
  email: 'mailto:?subject={title}&body={url}',
};

/** Share URLs are templates; the behaviour fills in the current page URL and title. */
export const shareButtons: WidgetRenderer = (c) =>
  h('ul', { class: cx('lpb-share', `lpb-share--${c.shape ?? 'rounded'}`), 'data-lpb': 'share' },
    (c.networks ?? []).map((item: any) => {
      const template = SHARE[item.network];
      if (!template) return null;
      const label = NETWORK_LABELS[item.network] ?? item.network;
      return h('li', null, h('a', { class: `lpb-share__link lpb-share--${item.network}`, href: template.replace('{url}', '').replace('{title}', ''), 'data-share': template, target: item.network === 'email' ? undefined : '_blank', rel: 'noopener noreferrer', 'aria-label': `Share on ${label}` },
        icon('share'), c.labels !== false ? h('span', null, label) : null));
    }));
