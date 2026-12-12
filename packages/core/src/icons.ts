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
  // Social networks (ADR 26), simple outlines in the same stroke style
  facebook: 'M15 3h-2.5A3.5 3.5 0 009 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 011-1H15z',
  'x-logo': 'M4 4h4.5L20 20h-4.5zM20 4l-6.6 7.3M4 20l6.6-7.3',
  instagram: 'M7 3h10a4 4 0 014 4v10a4 4 0 01-4 4H7a4 4 0 01-4-4V7a4 4 0 014-4zM12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM17.5 6.5v.01',
  linkedin: 'M4 9h3.5v11H4zM5.75 4.5v.01M10.5 20V9H14v1.5a3.5 3.5 0 016.5 2V20H17v-6.5a1.5 1.5 0 00-3 0V20z',
  youtube: 'M3 8a3 3 0 013-3h12a3 3 0 013 3v8a3 3 0 01-3 3H6a3 3 0 01-3-3zM10 9l5 3-5 3z',
  tiktok: 'M14 3v11.5a3.5 3.5 0 11-3.5-3.5M14 3c.5 2.5 2.5 4.5 5 4.5',
  github: 'M9 19c-4 1.2-4-2-5.5-2.5M14.5 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 00-1.3-3.2 4.3 4.3 0 00-.1-3.2s-1-.3-3.4 1.3a11.6 11.6 0 00-6.2 0C6.1 2.8 5.1 3.1 5.1 3.1a4.3 4.3 0 00-.1 3.2A4.6 4.6 0 003.7 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21',
  whatsapp: 'M4 20l1.3-3.9A8 8 0 1112 20a8 8 0 01-4.1-1.1zM9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 1a4 4 0 01-2.5-2.5l1-1-1-2z',
  telegram: 'M21 4L3 11l6 2.5M21 4l-3 16-9-6.5M21 4L9 13.5V19l3-3',
  pinterest: 'M12 3a9 9 0 00-3.3 17.4M11 13.5c-.7 3-1.2 5.3-2 7.5M8.5 13a4 4 0 01-.5-2.5C8 7.5 10 6 12.5 6S17 7.8 17 10.5 15.5 15 13.5 15c-1.3 0-2.3-.8-2.5-1.5',
  reddit: 'M12 8c4.4 0 8 2.5 8 5.5S16.4 19 12 19s-8-2.5-8-5.5S7.6 8 12 8zM12 8l1-5 4 1M19 4.5v.01M9 13v.01M15 13v.01M9.5 16c1.5 1 3.5 1 5 0',
};

/** Icon of each social network; `x` is named x-logo, as `x` is the close icon. */
const NETWORK_ICONS: Record<string, string> = { x: 'x-logo', email: 'mail' };

/** Names of social networks, for accessible names. */
export const NETWORK_LABELS: Record<string, string> = {
  facebook: 'Facebook', x: 'X', instagram: 'Instagram', linkedin: 'LinkedIn', youtube: 'YouTube', tiktok: 'TikTok',
  github: 'GitHub', whatsapp: 'WhatsApp', telegram: 'Telegram', pinterest: 'Pinterest', reddit: 'Reddit', email: 'E-mail',
};

/** The icon name of a social network: its own icon, or the generic link icon (ADR 26). */
export function networkIcon(network: string): string {
  const name = NETWORK_ICONS[network] ?? network;
  return Object.prototype.hasOwnProperty.call(ICONS, name) ? name : 'link';
}

export function registerIcon(name: string, path: string): void {
  ICONS[name] = path;
}

export function hasIcon(name: string): boolean {
  return name in ICONS;
}

/** An icon by name, or the value as text (emoji, glyph). */
export function icon(name: string | undefined, size?: number): VNode | null {
  if (!name) return null;
  const path = Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : undefined;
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
