import { createElement, Fragment, type ReactNode } from 'react';
import type { AttrValue, SlotNode, VNode } from '@andmarruda/lpb-core';

/** HTML attribute names that React spells differently. */
const PROPS: Record<string, string> = {
  class: 'className', for: 'htmlFor', tabindex: 'tabIndex', frameborder: 'frameBorder', allowfullscreen: 'allowFullScreen',
  referrerpolicy: 'referrerPolicy', playsinline: 'playsInline', autoplay: 'autoPlay', novalidate: 'noValidate', readonly: 'readOnly',
  colspan: 'colSpan', rowspan: 'rowSpan', maxlength: 'maxLength', crossorigin: 'crossOrigin', srcset: 'srcSet', fetchpriority: 'fetchPriority', datetime: 'dateTime',
  autocomplete: 'autoComplete', 'stroke-dasharray': 'strokeDasharray', 'stroke-dashoffset': 'strokeDashoffset',
  'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap', 'stroke-linejoin': 'strokeLinejoin', 'fill-rule': 'fillRule', 'clip-rule': 'clipRule',
};

export type SlotRenderer = (slot: SlotNode, key: string) => ReactNode;

export function styleObject(style: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const declaration of style.split(';')) {
    const at = declaration.indexOf(':');
    if (at === -1) continue;
    const name = declaration.slice(0, at).trim();
    const value = declaration.slice(at + 1).trim();
    if (!name) continue;
    out[name.startsWith('--') ? name : name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = value;
  }
  return out;
}

function props(attrs: Record<string, AttrValue>, key: string): Record<string, unknown> {
  const out: Record<string, unknown> = { key };
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (name === 'style') out.style = styleObject(String(value));
    else out[PROPS[name] ?? name] = value === true ? true : value;
  }
  return out;
}

/** Renders core virtual nodes as React elements. */
export function renderVNode(node: VNode | VNode[], slot?: SlotRenderer, key = '0'): ReactNode {
  if (Array.isArray(node)) return node.map((child, i) => renderVNode(child, slot, `${key}.${i}`));
  if (node.kind === 'text') return node.text;
  if (node.kind === 'slot') return slot ? slot(node, key) : null;

  const elementProps = props(node.attrs, key);
  if (node.html !== undefined) {
    return createElement(node.tag, { ...elementProps, dangerouslySetInnerHTML: { __html: node.html } });
  }
  return node.children.length === 0
    ? createElement(node.tag, elementProps)
    : createElement(node.tag, elementProps, ...node.children.map((child, i) => renderVNode(child, slot, `${key}.${i}`)));
}

export { Fragment };
