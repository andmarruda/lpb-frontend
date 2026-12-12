import { safeUrl, sanitizeHtml } from '../sanitize.js';
import type { Link, Media, MediaRef, WidgetInstance } from '../types.js';
import { h, rawHtml, type AttrValue, type ElementNode, type VNode } from '../vnode.js';
import { dimension } from './shared.js';

export interface RenderOptions {
  /** Resolves {"$media": id} references (working trees and previews); payloads arrive resolved. */
  resolveMedia?: (id: string | number) => Media | null;
  /** Base URL of the delivery API, for widgets that load data (nav-menu). */
  apiBase?: string;
  /** Language of the page (payload.locale), for numbers and dates. */
  locale?: string;
}

/**
 * Where a widget sits on the page (ADR 27), worked out from the payload
 * alone so the server and the client render the same attributes.
 */
export interface WidgetPlace {
  /** Index of the top-level block, or -1 when the widget is rendered on its own */
  block: number;
  /** In a header block: one with a nav menu, or with position sticky or fixed */
  header: boolean;
  /** In the first top-level block that is not a header */
  lead: boolean;
  /** Columns of the grid the widget is in, when its styles state them */
  columns?: number;
  /** Shared by the whole page: whether the high fetch priority was given */
  shared: { high: boolean };
}

export interface ImageOptions {
  /** The widget's `priority` setting: auto (default), high or low */
  priority?: unknown;
  /** The widget's `sizes` setting, which overrides `defaultSizes` */
  sizes?: unknown;
  /** `sizes` from the widget's layout; without it, from the grid or 100vw */
  defaultSizes?: string;
  /** Hidden until an interaction (later slides, frames): lazy unless priority is high */
  deferred?: boolean;
  /** Whether the image may take the page's high fetch priority (default true) */
  lcp?: boolean;
}

export interface WidgetContext {
  instance: WidgetInstance;
  options: RenderOptions;
  /** Where the widget is on the page (ADR 27). */
  place: WidgetPlace;
  /**
   * An <img> of a media record with its size, responsive variants and
   * loading priority (ADR 27). `attrs` (alt, class…) follow src.
   */
  img(media: Media, attrs?: Record<string, AttrValue>, options?: ImageOptions): ElementNode;
  /** A resolved media record, from a payload value or a reference. */
  media(value: unknown): Media | null;
  /** Sanitised rich text in a wrapper element. */
  richText(html: unknown, tag?: string, className?: string): VNode | null;
  /** href/target/rel of a link field, or {} without a link. */
  link(value: unknown): Record<string, AttrValue>;
  /** Unique id prefix for ARIA relations inside the widget. */
  uid(suffix: string): string;
}

export type WidgetRenderer = (config: any, ctx: WidgetContext) => VNode | VNode[] | null;

const SIZES = /^[a-z0-9\s().,:%+*/-]{1,300}$/i;

/** `srcset` of a media record: its variants (meta.variants) and the original, when it has variants. */
export function mediaSrcset(media: Media): string | undefined {
  const variants = Array.isArray(media.meta?.['variants']) ? (media.meta['variants'] as any[]) : [];
  const widths = new Map<number, string>();
  for (const variant of variants) {
    const width = dimension(variant?.width);
    const url = safeUrl(variant?.url);
    if (width && url && !widths.has(width)) widths.set(width, url);
  }
  if (widths.size === 0) return undefined;
  const original = dimension(media.meta?.['width']);
  if (original && media.url && !widths.has(original)) widths.set(original, media.url);
  // Spaces and commas separate candidates: encode them in URLs
  return [...widths].sort(([a], [b]) => a - b).map(([width, url]) => `${url.replace(/\s/g, '%20').replace(/,/g, '%2C')} ${width}w`).join(', ');
}

/** A width as a share of the viewport: 33.33vw. */
export const vw = (share: number) => `${Math.round(share * 100) / 100}vw`;

const UNPLACED: WidgetPlace = { block: -1, header: false, lead: false, shared: { high: true } };

export function createContext(instance: WidgetInstance, options: RenderOptions, place: WidgetPlace = UNPLACED): WidgetContext {
  return {
    instance,
    options,
    place,
    img(media, attrs = {}, image = {}) {
      const srcset = mediaSrcset(media);
      let sizes: string | undefined;
      if (srcset) {
        sizes = typeof image.sizes === 'string' && SIZES.test(image.sizes.trim()) ? image.sizes.trim()
          : image.defaultSizes ?? (place.columns && place.columns > 1 ? `(max-width: 767px) 100vw, ${vw(100 / place.columns)}` : '100vw');
      }
      let loading: 'eager' | 'lazy' = 'lazy';
      let high = false;
      if (image.priority === 'high') {
        loading = 'eager';
        high = true;
      } else if (image.priority !== 'low' && !image.deferred && (place.lead || place.header)) {
        loading = 'eager';
        // The first image of the first block is the likely largest paint
        if (place.lead && !place.shared.high && image.lcp !== false) high = place.shared.high = true;
      }
      return h('img', {
        src: media.url ?? undefined, ...attrs, width: dimension(media.meta?.['width']), height: dimension(media.meta?.['height']), srcset, sizes,
        loading, fetchpriority: high ? 'high' : undefined, decoding: 'async',
      });
    },
    media(value) {
      if (!value || typeof value !== 'object') return null;
      const media = '$media' in (value as MediaRef) ? options.resolveMedia?.((value as MediaRef).$media) ?? null : 'url' in (value as Media) ? (value as Media) : null;
      // A media URL lands in href/src attributes: only safe schemes
      return media ? { ...media, url: safeUrl(media.url) ?? null } : null;
    },
    richText(html, tag = 'div', className = 'lpb-rich-text') {
      return typeof html === 'string' && html !== '' ? rawHtml(tag, { class: className }, sanitizeHtml(html)) : null;
    },
    link(value) {
      const link = value as Link | null | undefined;
      const href = safeUrl(link?.url);
      if (!href) return {};
      return link?.target === '_blank' ? { href, target: '_blank', rel: 'noopener noreferrer' } : { href };
    },
    uid(suffix) {
      return `lpb-${instance.id.toLowerCase()}-${suffix}`;
    },
  };
}

export function mediaAlt(media: Media | null, fallback?: string): string {
  const alt = media?.meta?.['alt'];
  return fallback ?? (typeof alt === 'string' ? alt : '');
}
