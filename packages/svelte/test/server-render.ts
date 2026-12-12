/** Server HTML of the fixtures, loaded by global-setup.ts with Vite's SSR loader. */
import { h } from '@andmarruda/lpb-core';
import { pageFixture, featureFixtures, widgetFixtures } from '@andmarruda/lpb-conformance';
import { prerender } from '../src/lib/server.js';
import Custom from './Custom.svelte';
import { probePayload } from './probe.js';

export function renderFixtures() {
  return {
    widgets: Object.fromEntries([...widgetFixtures, ...featureFixtures].map((f) => [f.name, prerender(f.payload, { static: true })])),
    custom: prerender(pageFixture, { components: { heading: Custom } }),
    probe: prerender(probePayload, { renderers: { probe: () => h('div', { 'data-lpb': 'svelte-probe' }) } }),
  };
}
