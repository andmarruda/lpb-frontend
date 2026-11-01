import type { Renderer2 } from '@angular/core';
import type { SlotNode, VNode } from '@andmarruda/lpb-core';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Builds core virtual nodes with Renderer2, so it works in the browser and
 * with Angular server rendering. Slots get an empty host element that the
 * caller fills with an application component.
 */
export function buildNodes(renderer: Renderer2, parent: unknown, nodes: VNode[], onSlot: (slot: SlotNode, host: unknown) => void, svg = false): void {
  for (const node of nodes) {
    if (node.kind === 'text') {
      renderer.appendChild(parent, renderer.createText(node.text));
      continue;
    }
    if (node.kind === 'slot') {
      const host = renderer.createElement('div');
      renderer.setAttribute(host, 'class', node.className);
      renderer.setAttribute(host, 'data-lpb-widget', node.instance.widget);
      renderer.appendChild(parent, host);
      onSlot(node, host);
      continue;
    }

    const inSvg = svg || node.tag === 'svg';
    const element = renderer.createElement(node.tag, inSvg ? SVG_NS : undefined);
    for (const [name, value] of Object.entries(node.attrs)) {
      if (value === null || value === undefined || value === false) continue;
      renderer.setAttribute(element, name, value === true ? '' : String(value));
    }
    if (node.html !== undefined) {
      // Trusted: rich text is sanitised by the core; the html widget is raw by design
      renderer.setProperty(element, 'innerHTML', node.html);
    } else {
      buildNodes(renderer, element, node.children, onSlot, inSvg);
    }
    renderer.appendChild(parent, element);
  }
}
