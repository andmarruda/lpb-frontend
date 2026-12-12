/**
 * The page as a VNode tree, shared by every framework package.
 *
 *   <div class="lpb-page">
 *     <div class="lpb-block lpb-block--flex lpb-n-{id}" id="{anchor}">   widgets first, then child blocks
 *       <div class="lpb-widget lpb-w-{name} lpb-n-{id}">…</div>
 *
 * Widgets the application renders with its own components become slots.
 * Unknown widgets render an empty placeholder (data-lpb-missing) so a page
 * never breaks because a widget was removed.
 *
 * Widgets learn where they are (ADR 27): the top-level block index, whether
 * it is a header or the first block, and the grid columns around them. It
 * comes from the payload only, so server and client renders agree.
 */
import type { Block, PagePayload, WidgetInstance } from './types.js';
import { nodeClass } from './styles.js';
import { cx, h, type SlotNode, type VNode } from './vnode.js';
import { builtInWidgets, createContext, type RenderOptions, type WidgetPlace, type WidgetRenderer } from './widgets/index.js';

export interface PageRenderOptions extends RenderOptions {
  /** Widget names rendered by application components (become slots). */
  components?: Iterable<string>;
  /** Extra or replacement VNode renderers by widget name. */
  renderers?: Record<string, WidgetRenderer>;
}

export function widgetClass(instance: WidgetInstance): string {
  return cx('lpb-widget', `lpb-w-${instance.widget.replace(/[^a-z0-9-]/gi, '-')}`, nodeClass(instance.id));
}

const ANCHOR = /^[A-Za-z][A-Za-z0-9_-]{0,99}$/;

/** A block's anchor (ADR 28), or undefined when it is not a valid id. */
export function blockAnchor(block: Pick<Block, 'anchor'>): string | undefined {
  return typeof block.anchor === 'string' && ANCHOR.test(block.anchor) ? block.anchor : undefined;
}

/** The value of a base style property of a block (no breakpoint, no state). */
function baseStyle(block: Block, property: string): string | undefined {
  let found: string | undefined;
  for (const variant of block.styles ?? []) {
    if (variant.breakpoint || variant.state) continue;
    const value = variant.props?.[property];
    if (typeof value === 'string' || typeof value === 'number') found = String(value).trim().toLowerCase();
  }
  return found;
}

/** Columns of a grid block from its grid-template-columns, when they are a fixed count. */
export function gridColumns(block: Block): number | undefined {
  if (block.type !== 'grid') return undefined;
  const template = baseStyle(block, 'grid-template-columns');
  if (!template) return undefined;
  const repeat = /^repeat\(\s*(\d+)\s*,/.exec(template);
  const count = repeat ? Number(repeat[1]) : /^[^()]*(\([^()]*\)[^()]*)*$/.test(template) && !template.includes('repeat(')
    ? template.replace(/\([^()]*\)/g, '()').split(/\s+/).filter(Boolean).length : 0;
  return count >= 1 && count <= 12 ? count : undefined;
}

/** A header block: one with a nav menu, or pinned with position sticky or fixed. */
export function isHeaderBlock(block: Block): boolean {
  const position = baseStyle(block, 'position');
  if (position === 'sticky' || position === 'fixed') return true;
  const hasNav = (b: Block): boolean => (b.widgets ?? []).some((w) => w.widget === 'nav-menu') || (b.children ?? []).some(hasNav);
  return hasNav(block);
}

/** Where each top-level block is (ADR 27): header blocks, and the first block that is not one (the lead). */
export function blockPlaces(blocks: Block[]): WidgetPlace[] {
  const shared = { high: false };
  let leadFound = false;
  return blocks.map((block, index) => {
    const header = isHeaderBlock(block);
    const lead = !header && !leadFound;
    if (lead) leadFound = true;
    return { block: index, header, lead, columns: gridColumns(block), shared };
  });
}

export function renderWidget(instance: WidgetInstance, options: PageRenderOptions = {}, components?: Set<string>, place?: WidgetPlace): VNode {
  const className = widgetClass(instance);
  if (components?.has(instance.widget)) {
    return { kind: 'slot', instance, className } satisfies SlotNode;
  }

  const renderer = options.renderers?.[instance.widget] ?? builtInWidgets[instance.widget];
  if (!renderer) {
    return h('div', { class: className, 'data-lpb-widget': instance.widget, 'data-lpb-missing': '' });
  }

  let content: VNode | VNode[] | null;
  try {
    content = renderer(instance.config ?? {}, createContext(instance, options, place));
  } catch {
    // A malformed config must not take the page down
    content = null;
  }
  return h('div', { class: className, 'data-lpb-widget': instance.widget }, content);
}

export function renderBlock(block: Block, options: PageRenderOptions = {}, components?: Set<string>, place?: WidgetPlace): VNode {
  const set = components ?? new Set(options.components ?? []);
  // A flex block inside a grid cell keeps the grid's columns
  const own = place && block.type === 'grid' ? { ...place, columns: gridColumns(block) } : place;
  return h('div', { class: cx('lpb-block', `lpb-block--${block.type === 'grid' ? 'grid' : 'flex'}`, nodeClass(block.id)), id: blockAnchor(block), 'data-lpb-block': block.id },
    (block.widgets ?? []).map((widget) => renderWidget(widget, options, set, own)),
    (block.children ?? []).map((child) => renderBlock(child, options, set, own)));
}

export function renderBlocks(blocks: Block[], options: PageRenderOptions = {}): VNode[] {
  const components = new Set(options.components ?? []);
  const places = blockPlaces(blocks);
  return blocks.map((block, i) => renderBlock(block, options, components, places[i]));
}

export function renderPage(payload: Pick<PagePayload, 'blocks' | 'locale' | 'dir'>, options: PageRenderOptions = {}): VNode {
  const locale = options.locale ?? payload.locale;
  return h('div', { class: 'lpb-page', lang: payload.locale, dir: payload.dir }, renderBlocks(payload.blocks ?? [], { ...options, locale }));
}
