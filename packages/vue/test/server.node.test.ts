// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { featureFixtures, pageFixture, widgetFixtures } from '@andmarruda/lpb-conformance';
import { prerender } from '../src/server.js';

describe('@andmarruda/lpb-vue/server without a DOM', () => {
  it('prerenders every widget fixture', async () => {
    expect(typeof document).toBe('undefined');
    for (const fixture of widgetFixtures) {
      const html = await prerender(fixture.payload);
      expect(html).toContain('<div class="lpb-page">');
      expect(html).toContain(`data-lpb-widget="${fixture.name}"`);
    }
    for (const fixture of featureFixtures) expect(await prerender(fixture.payload)).toContain('<div class="lpb-page">');
    expect(await prerender(pageFixture)).toContain('@media (max-width:767px)');
  });
});
