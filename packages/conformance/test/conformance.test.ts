import { describe, expect, it } from 'vitest';
import { isPrerendered, prerender, renderPage, renderToString, treeCss } from '@andmarruda/lpb-core';
import { expectedHtml, hiddenContentFixtures, markupText, missingTexts, normalizeHtml, pageFixture, widgetFixtures } from '../src/index.js';

describe('conformance fixtures', () => {
  it('covers every built-in widget', () => {
    expect(widgetFixtures).toHaveLength(50);
  });

  it('resolves media and normalises reference HTML stably', () => {
    const image = widgetFixtures.find((f) => f.name === 'image')!;
    expect(expectedHtml(image.payload)).toContain('src="https://cdn.example/media/1.jpg"');
    for (const fixture of [...widgetFixtures.map((f) => f.payload), pageFixture]) {
      const html = expectedHtml(fixture);
      expect(normalizeHtml(normalizeHtml(html))).toBe(normalizeHtml(html));
    }
  });

  it('normalises attribute order, boolean attributes and styles', () => {
    expect(normalizeHtml('<div style="color: red; " id="a" hidden="">x  y</div>')).toBe(normalizeHtml('<div hidden id="a" style="color:red">x y</div>'));
  });

  it('sanitises the page fixture', () => {
    expect(expectedHtml(pageFixture)).not.toContain('<script>');
    expect(expectedHtml(pageFixture)).toContain('data-lpb-missing');
  });
});

describe('prerendered markup (ADR 23)', () => {
  it.each(widgetFixtures.map((f) => [f.name, f.payload] as const))('%s: core prerender is the reference page with its styles', (_, payload) => {
    const html = prerender(payload);
    const css = treeCss(payload.blocks);
    expect(html).toBe((css ? `<style data-lpb-styles="">${css}</style>` : '') + expectedHtml(payload));
  });

  it('lists the library widgets whose content is hidden by interaction', () => {
    expect(hiddenContentFixtures.map((f) => f.name).sort()).toEqual([
      'accordion', 'animated-headline', 'flip-box', 'hotspot', 'image-carousel', 'media-carousel', 'off-canvas', 'scene',
      'scrollytelling', 'slides', 'tabs', 'testimonial-carousel', 'toggle', 'video-playlist',
    ]);
    for (const fixture of hiddenContentFixtures) expect(fixture.texts.length, fixture.name).toBeGreaterThan(1);
  });

  it.each(hiddenContentFixtures.map((f) => [f.name, f.payload, f.texts] as const))('%s: content hidden by interaction is in the markup', (_, payload, texts) => {
    expect(missingTexts(prerender(payload), texts)).toEqual([]);
  });

  it('reads markup as a crawler does', () => {
    expect(markupText('<style>.a{b:c}</style><p>Fish &amp; chips</p><img alt="A &quot;cat&quot;"><details><summary>Q</summary><p>A</p></details>')).toBe('Fish & chips Q A A "cat"');
    expect(missingTexts('<p>One</p>', ['One', 'Two'])).toEqual(['Two']);
  });

  it('renders the reference page with its styles, an extra class and slots', () => {
    const html = prerender(pageFixture, { className: 'site', components: ['heading'], slot: (node) => `<h1>${node.instance.widget}</h1>` });
    expect(html.startsWith('<style data-lpb-styles="">')).toBe(true);
    expect(html).toContain('@media (max-width:767px)');
    expect(html).toContain('<div class="lpb-page site"');
    expect(html).toContain('<h1>heading</h1>');
    expect(prerender(null)).toBe('');
  });

  it('tells prerendered mount elements apart', () => {
    const element = document.createElement('div');
    expect(isPrerendered(element)).toBe(false);
    element.innerHTML = '\n  <!-- x -->\n';
    expect(isPrerendered(element)).toBe(false);
    element.innerHTML = renderToString(renderPage(pageFixture));
    expect(isPrerendered(element)).toBe(true);
    expect(isPrerendered(null)).toBe(false);
  });
});
