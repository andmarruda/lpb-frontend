import { icon } from '../icons.js';
import { cx, h } from '../vnode.js';
import type { WidgetRenderer } from './context.js';

/** The menu is loaded from the delivery API by the behaviour (GET {apiBase}/menus/{location}). */
export const navMenu: WidgetRenderer = (c, ctx) =>
  h('nav', { class: cx('lpb-nav', `lpb-nav--${c.layout ?? 'horizontal'}`, `lpb-align-${c.align ?? 'left'}`), 'data-lpb': 'nav-menu', 'data-location': c.location, 'data-api': ctx.options.apiBase ?? '/lpb/api', 'aria-label': c.location },
    c.layout === 'dropdown' ? h('button', { type: 'button', class: 'lpb-nav__toggle', 'aria-expanded': 'false', 'aria-label': 'Menu', 'data-lpb-toggle': '' }, icon('menu')) : null,
    h('ul', { class: 'lpb-nav__list', 'data-lpb-menu': '' }));

/** Filled by the behaviour from the headings of the page. */
export const tableOfContents: WidgetRenderer = (c) => {
  const levels = (c.headings ?? ['h2', 'h3']).filter((l: string) => /^h[1-6]$/.test(l));
  const body = h(c.numbered ? 'ol' : 'ul', { class: 'lpb-toc__list', 'data-lpb-toc-list': '' });
  return h('nav', { class: 'lpb-toc', 'data-lpb': 'toc', 'data-levels': levels.join(','), 'aria-label': c.title ?? 'Table of contents' },
    c.collapsible
      ? h('details', { open: true }, h('summary', { class: 'lpb-toc__title' }, c.title ?? 'Table of contents'), body)
      : [h('p', { class: 'lpb-toc__title' }, c.title ?? 'Table of contents'), body]);
};
