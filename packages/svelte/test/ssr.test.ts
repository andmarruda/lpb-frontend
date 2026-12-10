// @vitest-environment node
import { render } from 'svelte/server';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { expectedHtml, normalizeHtml, pageFixture } from '@andmarruda/lpb-conformance';
import LpbPage from '../src/lib/LpbPage.svelte';
import { prerender } from '../src/lib/server.js';
import { prerender as corePrerender } from '@andmarruda/lpb-core';

describe('@andmarruda/lpb-svelte server rendering', () => {
  it('renders the reference page on the server', () => {
    const { body } = render(LpbPage, { props: { payload: pageFixture } });
    const { window } = new JSDOM('');
    (globalThis as any).document = window.document;
    try {
      expect(normalizeHtml(body.replace(/<style[^>]*>.*?<\/style>/s, ''))).toBe(normalizeHtml(expectedHtml(pageFixture)));
    } finally {
      delete (globalThis as any).document;
    }
  });

  it('prerenders a page without a DOM, as the core does', () => {
    expect(typeof document).toBe('undefined');
    const html = prerender(pageFixture);
    expect(prerender(null)).toBe('');
    const { window } = new JSDOM('');
    (globalThis as any).document = window.document;
    try {
      expect(normalizeHtml(html)).toBe(normalizeHtml(corePrerender(pageFixture)));
    } finally {
      delete (globalThis as any).document;
    }
  });
});
