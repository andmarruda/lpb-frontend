/**
 * A small built-in icon set: 24x24 stroke icons drawn from simple shapes.
 * Icon fields accept one of these names; any other value (e.g. an emoji) is
 * rendered as text. Applications can add icons with registerIcon().
 */
import { h, type VNode } from './vnode.js';

const ICONS: Record<string, string> = {
  check: 'M5 12l5 5L20 7',
  x: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  'arrow-right': 'M5 12h14M13 6l6 6-6 6',
  'arrow-left': 'M19 12H5M11 6l-6 6 6 6',
  'arrow-up': 'M12 19V5M6 11l6-6 6 6',
  'arrow-down': 'M12 5v14M6 13l6 6 6-6',
  'chevron-right': 'M9 6l6 6-6 6',
  'chevron-left': 'M15 6l-6 6 6 6',
  'chevron-down': 'M6 9l6 6 6-6',
  'chevron-up': 'M6 15l6-6 6 6',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z',
  circle: 'M12 3a9 9 0 100 18 9 9 0 000-18z',
  info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7.5v.5',
  alert: 'M12 3L2 20h20L12 3zM12 10v4M12 17v.5',
  'help': 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17v.5',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z',
  mail: 'M3 6h18v12H3zM3 6l9 7 9-7',
  'map-pin': 'M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11zM12 7.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  user: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21a8 8 0 0116 0',
  users: 'M9 5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM2 20a7 7 0 0114 0M16 5.5a3 3 0 010 6M18 14a6 6 0 014 6',
  search: 'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM15.5 15.5L21 21',
  home: 'M3 11l9-7 9 7M5 9.5V20h5v-6h4v6h5V9.5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  quote: 'M5 17h4l1-5V7H5v5h3M14 17h4l1-5V7h-5v5h3',
  rocket: 'M12 3c3 2 5 5.5 5 9.5L15 17H9l-2-4.5C7 8.5 9 5 12 3zM12 8.5v2M9 17l-2 4M15 17l2 4M12 17v4',
  zap: 'M13 3L4 14h7l-1 7 9-11h-7z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z',
  cart: 'M3 4h2l2.5 11h11L21 7H6.5M9 20a1 1 0 100-2 1 1 0 000 2zM18 20a1 1 0 100-2 1 1 0 000 2z',
  gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1-3-5-3.5-5-1s5 1 5 1zM12 7c1-3 5-3.5 5-1s-5 1-5 1z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  share: 'M18 5a2 2 0 100 4 2 2 0 000-4zM6 10a2 2 0 100 4 2 2 0 000-4zM18 15a2 2 0 100 4 2 2 0 000-4zM8 11l8-4M8 13l8 4',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
  chat: 'M4 5h16v11H9l-5 4z',
  award: 'M12 3a6 6 0 100 12 6 6 0 000-12zM8.5 14L7 21l5-3 5 3-1.5-7',
  thumb: 'M7 11v9H4v-9zM7 11l4-8a2 2 0 012 2v4h6a2 2 0 012 2.3l-1.3 6.5A2 2 0 0117.7 20H7',
};

/** Two-letter marks for social networks (no brand artwork is bundled). */
export const NETWORK_LABELS: Record<string, string> = {
  facebook: 'Facebook', x: 'X', instagram: 'Instagram', linkedin: 'LinkedIn', youtube: 'YouTube', tiktok: 'TikTok',
  github: 'GitHub', whatsapp: 'WhatsApp', telegram: 'Telegram', pinterest: 'Pinterest', reddit: 'Reddit', email: 'E-mail',
};

export function registerIcon(name: string, path: string): void {
  ICONS[name] = path;
}

export function hasIcon(name: string): boolean {
  return name in ICONS;
}

/** An icon by name, or the value as text (emoji, glyph). */
export function icon(name: string | undefined, size?: number): VNode | null {
  if (!name) return null;
  const path = ICONS[name];
  if (!path) return h('span', { class: 'lpb-icon lpb-icon--text', 'aria-hidden': 'true' }, name);
  return h(
    'svg',
    {
      class: 'lpb-icon',
      viewBox: '0 0 24 24',
      width: size ?? '1em',
      height: size ?? '1em',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    h('path', { d: path }),
  );
}
