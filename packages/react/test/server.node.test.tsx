// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { prerender as corePrerender } from '@andmarruda/lpb-core';
import { pageFixture, featureFixtures, widgetFixtures } from '@andmarruda/lpb-conformance';
import { prerender } from '../src/server.js';

describe('@andmarruda/lpb-react/server without a DOM', () => {
  it('prerenders every widget fixture', () => {
    expect(typeof document).toBe('undefined');
    for (const fixture of [...widgetFixtures.map((f) => f.payload), ...featureFixtures.map((f) => f.payload), pageFixture]) {
      expect(prerender(fixture).replace(/<!-- -->/g, '')).toContain(corePrerender(fixture).slice(0, 60));
    }
  });
});
