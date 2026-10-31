/**
 * Framework-neutral virtual nodes. Built-in widgets are written once as
 * functions returning VNodes; each framework package renders VNodes with its
 * own primitives (createElement, h, svelte:element, Renderer2).
 */

export type AttrValue = string | number | boolean | null | undefined;

export interface ElementNode {
  kind: 'element';
  tag: string;
  attrs: Record<string, AttrValue>;
  children: VNode[];
  /** Trusted (already sanitised) inner HTML; replaces children. */
  html?: string;
}

export interface TextNode {
  kind: 'text';
  text: string;
}

/**
 * A widget the application renders with its own framework component
 * (custom widgets, or overrides of built-in ones).
 */
export interface SlotNode {
  kind: 'slot';
  instance: import('./types.js').WidgetInstance;
  className: string;
}

export type VNode = ElementNode | TextNode | SlotNode;

export type Child = VNode | string | number | null | undefined | false | Child[];

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

export function h(tag: string, attrs: Record<string, AttrValue> | null = null, ...children: Child[]): ElementNode {
  return { kind: 'element', tag, attrs: attrs ?? {}, children: normalize(children) };
}

/** An element whose content is trusted HTML (sanitise it first). */
export function rawHtml(tag: string, attrs: Record<string, AttrValue> | null, html: string): ElementNode {
  return { kind: 'element', tag, attrs: attrs ?? {}, children: [], html };
}

export function text(value: string | number): TextNode {
  return { kind: 'text', text: String(value) };
}

export function normalize(children: Child[]): VNode[] {
  const out: VNode[] = [];
  for (const child of children) {
    if (child === null || child === undefined || child === false || child === '') continue;
    if (Array.isArray(child)) out.push(...normalize(child));
    else if (typeof child === 'string' || typeof child === 'number') out.push(text(child));
    else out.push(child);
  }
  return out;
}

/** Joins class names, skipping empty ones. */
export function cx(...names: Array<string | false | null | undefined>): string {
  return names.filter(Boolean).join(' ');
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function isVoid(tag: string): boolean {
  return VOID.has(tag);
}

/**
 * HTML of a VNode tree. Slots render through `slot`; without it they become
 * an empty placeholder element.
 */
export function renderToString(node: VNode | VNode[], slot?: (node: SlotNode) => string): string {
  if (Array.isArray(node)) return node.map((child) => renderToString(child, slot)).join('');
  if (node.kind === 'text') return escapeHtml(node.text);
  if (node.kind === 'slot') return slot ? slot(node) : `<div class="${escapeHtml(node.className)}" data-lpb-slot="${escapeHtml(node.instance.widget)}"></div>`;

  const attrs = Object.entries(node.attrs)
    .filter(([, value]) => value !== null && value !== undefined && value !== false)
    .map(([name, value]) => (value === true ? ` ${name}` : ` ${name}="${escapeHtml(String(value))}"`))
    .join('');
  if (isVoid(node.tag)) return `<${node.tag}${attrs}>`;
  const inner = node.html !== undefined ? node.html : renderToString(node.children, slot);
  return `<${node.tag}${attrs}>${inner}</${node.tag}>`;
}
