/** Canonical page tree (format_version 1), as delivered by Laravel Page Builder. */

export type CssValue = string | number | { $var: string };

export interface StyleVariant {
  breakpoint: string | null;
  state: 'hover' | 'focus' | 'active' | null;
  props: Record<string, CssValue>;
}

/** A media reference as stored in the working tree. */
export interface MediaRef {
  $media: string | number;
}

/** A media record as resolved in delivery payloads. */
export interface Media {
  id: string | number;
  url: string | null;
  mime_type: string;
  meta: Record<string, unknown>;
}

export interface Link {
  url: string;
  target?: '_self' | '_blank';
  label?: string;
}

export interface WidgetInstance<C = Record<string, unknown>> {
  id: string;
  widget: string;
  schema_version: number;
  config: C;
  styles: StyleVariant[];
}

export type BlockType = 'flex' | 'grid';

export interface Block {
  id: string;
  type: BlockType;
  /** In-page link target, written as the block element's id (ADR 28 of the Laravel package). */
  anchor?: string | null;
  styles: StyleVariant[];
  widgets: WidgetInstance[];
  children: Block[];
}

export interface Seo {
  title?: string;
  description?: string;
  og_title?: string;
  og_description?: string;
  og_image?: string;
  canonical?: string;
  robots?: string;
}

export interface Metatag {
  name?: string;
  property?: string;
  content: string;
}

export interface PagePayload {
  format_version: 1;
  page: { id: string; slug: string; title: string; seo: Seo | null; metatags: Metatag[] };
  template: { id: string; slug: string } | null;
  revision_id: string | null;
  design_version: number | null;
  blocks: Block[];
  /** BCP 47 language of this version of the page (ADR 22 of the Laravel package). */
  locale?: string;
  /** Text direction of the language. */
  dir?: 'ltr' | 'rtl';
  /** Published language versions of the page, for hreflang links (`x-default` included). */
  alternates?: Array<{ locale: string; url: string }>;
}

/** The working tree returned by the editor API: references unresolved, with tree_version. */
export interface WorkingTree extends PagePayload {
  tree_version: number;
}

/** Breakpoint keys mapped to their maximum width in px (null for the base). */
export type Breakpoints = Record<string, number | null>;

export const DEFAULT_BREAKPOINTS: Breakpoints = { desktop: null, tablet: 1024, mobile: 767 };
