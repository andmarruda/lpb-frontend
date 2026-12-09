/**
 * The page as a VNode tree, shared by every framework package.
 *
 *   <div class="lpb-page">
 *     <div class="lpb-block lpb-block--flex lpb-n-{id}">   widgets first, then child blocks
 *       <div class="lpb-widget lpb-w-{name} lpb-n-{id}">…</div>
 *
 * Widgets the application renders with its own components become slots.
 * Unknown widgets render an empty placeholder (data-lpb-missing) so a page
 * never breaks because a widget was removed.
 */
import type { Block, PagePayload, WidgetInstance } from './types.js';
import { nodeClass } from './styles.js';
import { cx, h, type SlotNode, type VNode } from './vnode.js';
import { builtInWidgets, createContext, type RenderOptions, type WidgetRenderer } from './widgets/index.js';

export interface PageRenderOptions extends RenderOptions {
  /** Widget names rendered by application components (become slots). */
  components?: Iterable<string>;
  /** Extra or replacement VNode renderers by widget name. */
  renderers?: Record<string, WidgetRenderer>;
}

export function widgetClass(instance: WidgetInstance): string {
  return cx('lpb-widget', `lpb-w-${instance.widget.replace(/[^a-z0-9-]/gi, '-')}`, nodeClass(instance.id));
}

export function renderWidget(instance: WidgetInstance, options: PageRenderOptions = {}, components?: Set<string>): VNode {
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
    content = renderer(instance.config ?? {}, createContext(instance, options));
  } catch {
    // A malformed config must not take the page down
    content = null;
  }
  return h('div', { class: className, 'data-lpb-widget': instance.widget }, content);
}

export function renderBlock(block: Block, options: PageRenderOptions = {}, components?: Set<string>): VNode {
  const set = components ?? new Set(options.components ?? []);
  return h('div', { class: cx('lpb-block', `lpb-block--${block.type === 'grid' ? 'grid' : 'flex'}`, nodeClass(block.id)), 'data-lpb-block': block.id },
    (block.widgets ?? []).map((widget) => renderWidget(widget, options, set)),
    (block.children ?? []).map((child) => renderBlock(child, options, set)));
}

export function renderBlocks(blocks: Block[], options: PageRenderOptions = {}): VNode[] {
  const components = new Set(options.components ?? []);
  return blocks.map((block) => renderBlock(block, options, components));
}

export function renderPage(payload: Pick<PagePayload, 'blocks' | 'locale' | 'dir'>, options: PageRenderOptions = {}): VNode {
  const locale = options.locale ?? payload.locale;
  return h('div', { class: 'lpb-page', lang: payload.locale, dir: payload.dir }, renderBlocks(payload.blocks ?? [], { ...options, locale }));
}
