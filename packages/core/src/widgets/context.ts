import { safeUrl, sanitizeHtml } from '../sanitize.js';
import type { Link, Media, MediaRef, WidgetInstance } from '../types.js';
import { rawHtml, type AttrValue, type VNode } from '../vnode.js';

export interface RenderOptions {
  /** Resolves {"$media": id} references (working trees and previews); payloads arrive resolved. */
  resolveMedia?: (id: string | number) => Media | null;
  /** Base URL of the delivery API, for widgets that load data (nav-menu). */
  apiBase?: string;
  /** Language of the page (payload.locale), for numbers and dates. */
  locale?: string;
}

export interface WidgetContext {
  instance: WidgetInstance;
  options: RenderOptions;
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

export function createContext(instance: WidgetInstance, options: RenderOptions): WidgetContext {
  return {
    instance,
    options,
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
