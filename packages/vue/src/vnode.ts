import { h, type VNode as VueNode, type VNodeArrayChildren } from 'vue';
import type { AttrValue, SlotNode, VNode } from '@andmarruda/lpb-core';

export type SlotRenderer = (slot: SlotNode, key: string) => VueNode | null;

function props(attrs: Record<string, AttrValue>, key: string): Record<string, unknown> {
  const out: Record<string, unknown> = { key };
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    out[name] = value === true ? '' : value;
  }
  return out;
}

/** Renders core virtual nodes as Vue vnodes. */
export function renderVNode(node: VNode, slot?: SlotRenderer, key = '0'): VueNode | string | null {
  if (node.kind === 'text') return node.text;
  if (node.kind === 'slot') return slot ? slot(node, key) : null;

  const elementProps = props(node.attrs, key);
  if (node.html !== undefined) return h(node.tag, { ...elementProps, innerHTML: node.html });
  return h(node.tag, elementProps, renderChildren(node.children, slot, key));
}

export function renderChildren(nodes: VNode[], slot?: SlotRenderer, key = '0'): VNodeArrayChildren {
  return nodes.map((child, i) => renderVNode(child, slot, `${key}.${i}`));
}
