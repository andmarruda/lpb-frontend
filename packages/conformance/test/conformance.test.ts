import { describe, expect, it } from 'vitest';
import { expectedHtml, normalizeHtml, pageFixture, widgetFixtures } from '../src/index.js';

describe('conformance fixtures', () => {
  it('covers every built-in widget', () => {
    expect(widgetFixtures).toHaveLength(49);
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
