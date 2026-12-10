// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { prerender, renderPage, renderToString, treeCss } from '../src/index.js';
import { instance, media, payload, widgets } from './helpers.js';

const example = (name: string) => widgets.find((w) => w.name === name)!.example;
const page = (name: string, config: Record<string, unknown> = example(name)) =>
  payload([{ id: '01JBBLOCK0000000000000000A', type: 'flex', styles: [], widgets: [instance(name, config)], children: [] }]);

describe('prerender (ADR 23)', () => {
  it('runs without a DOM', () => {
    expect(typeof document).toBe('undefined');
    expect(typeof window).toBe('undefined');
    for (const widget of widgets) expect(prerender(page(widget.name), { resolveMedia: media })).toContain(`data-lpb-widget="${widget.name}"`);
  });

  it('writes the page styles before the page, as the framework components do', () => {
    const tree = payload([{ id: '01JBBLOCK0000000000000000B', type: 'flex', styles: [{ breakpoint: 'mobile', state: null, props: { gap: '4px' } }], widgets: [], children: [] }]);
    tree.locale = 'pt-BR';
    tree.dir = 'ltr';
    const html = prerender(tree);
    expect(html).toBe(`<style data-lpb-styles="">${treeCss(tree.blocks)}</style>${renderToString(renderPage(tree))}`);
    expect(html).toContain('<div class="lpb-page" lang="pt-BR" dir="ltr">');
    expect(prerender(page('heading', { text: 'Hi' }))).not.toContain('<style');
  });

  it('renders application widgets through the slot callback', () => {
    const html = prerender(page('heading', { text: 'Hi' }), { components: ['heading'], slot: (node) => `<div class="${node.className}">custom</div>` });
    expect(html).toContain('>custom</div>');
    expect(prerender(page('heading', { text: 'Hi' }), { components: ['heading'] })).toContain('data-lpb-slot="heading"');
  });

  it('renders inactive tabs hidden, not left out', () => {
    const html = prerender(page('tabs'));
    expect(html).toContain('<p>First tab.</p>');
    expect(html).toMatch(/role="tabpanel"[^>]*hidden><div class="lpb-rich-text"><p>Second tab\.<\/p>/);
  });

  it('renders closed accordion and toggle panels inside <details>', () => {
    for (const name of ['accordion', 'toggle']) {
      const html = prerender(page(name));
      const items = html.match(/<details[^>]*>[\s\S]*?<\/details>/g)!;
      expect(items).toHaveLength(2);
      expect(items[1]).not.toMatch(/<details[^>]* open/);
      expect(items[1]).toMatch(/lpb-accordion__content/);
    }
  });

  it('renders every slide of carousels and the off-canvas content', () => {
    expect(prerender(page('slides')).match(/class="lpb-carousel__slide"/g)).toHaveLength(2);
    expect(prerender(page('slides'))).toContain('Discover');
    const offCanvas = prerender(page('off-canvas'));
    expect(offCanvas).toMatch(/<dialog [^>]*>[\s\S]*Home[\s\S]*<\/dialog>/);
    expect(offCanvas).not.toMatch(/<dialog[^>]* open/);
  });

  it('renders scenes at their still frame, with their captions as text', () => {
    const html = prerender(page('scene'), { resolveMedia: media });
    expect(html).toContain('data-static-at=');
    expect(html).toContain('<figcaption class="lpb-scene__captions">');
    expect(html).toContain('Help is called.');
    expect(html).toContain('The ambulance arrives in minutes.');
  });
});
