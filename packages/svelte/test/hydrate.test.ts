import { flushSync, unmount } from 'svelte';
import { afterEach, describe, expect, inject, it, vi } from 'vitest';
import { h, prerender as corePrerender, registerBehavior } from '@andmarruda/lpb-core';
import { hiddenContentFixtures, missingTexts, normalizeHtml, pageFixture, featureFixtures, widgetFixtures } from '@andmarruda/lpb-conformance';
import { mountPage, type LpbPageProps } from '../src/lib/index.js';
import Custom from './Custom.svelte';
import { probePayload } from './probe.js';

const server = inject('svelteServer');
const mounted: Array<Record<string, any>> = [];
afterEach(() => { mounted.splice(0).forEach((c) => unmount(c)); document.body.innerHTML = ''; vi.restoreAllMocks(); });

/** Puts the server HTML in a mount element and hydrates it; returns Svelte warnings and logged errors. */
function hydrate(html: string, props: LpbPageProps) {
  const element = document.createElement('div');
  element.id = 'lpb-app';
  element.innerHTML = html;
  document.body.appendChild(element);
  const page = element.querySelector('.lpb-page');
  const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  mounted.push(mountPage(element, props));
  flushSync();
  return { element, page, problems: [...warned.mock.calls, ...logged.mock.calls] };
}

const comments = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '');

/** Markup of a fresh client mount (no server HTML) with the same props. */
function clientHtml(props: LpbPageProps): string {
  const element = document.createElement('div');
  document.body.appendChild(element);
  mounted.push(mountPage(element, props));
  flushSync();
  const html = normalizeHtml(comments(element.innerHTML));
  element.remove();
  return html;
}

describe('@andmarruda/lpb-svelte prerender (ADR 23)', () => {
  it.each([...widgetFixtures, ...featureFixtures].map((f) => [f.name, f.payload] as const))('%s: server markup equals the core markup and hydrates as is', (name, payload) => {
    const html = server.widgets[name];
    expect(normalizeHtml(html)).toBe(normalizeHtml(corePrerender(payload)));

    const { element, page, problems } = hydrate(html, { payload, static: true });
    expect(problems).toEqual([]);
    // Hydrated, not replaced
    expect(element.querySelector('.lpb-page')).toBe(page);
    expect(normalizeHtml(comments(element.innerHTML))).toBe(normalizeHtml(html));
    // Svelte does not check hydrated markup: compare it with a client render
    expect(normalizeHtml(comments(element.innerHTML))).toBe(clientHtml({ payload, static: true }));
  });

  it.each(hiddenContentFixtures.map((f) => [f.name, f.texts] as const))('%s: content hidden by interaction is in the server markup', (name, texts) => {
    expect(missingTexts(server.widgets[name], texts)).toEqual([]);
  });

  it('renders the application widget components on the server and hydrates them', () => {
    expect(server.custom).toContain('<strong class="custom">Welcome!</strong>');
    const { element, problems } = hydrate(server.custom, { payload: pageFixture, components: { heading: Custom } });
    expect(problems).toEqual([]);
    expect(element.querySelector('.custom')!.textContent).toBe('Welcome!');
  });

  it('attaches behaviours once after hydration', () => {
    const init = vi.fn();
    registerBehavior('svelte-probe', init);
    const renderers = { probe: () => h('div', { 'data-lpb': 'svelte-probe' }) };
    const { element, problems } = hydrate(server.probe, { payload: probePayload, renderers });
    expect(problems).toEqual([]);
    expect(init).toHaveBeenCalledTimes(1);
    const buttons = element.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[1].click();
    flushSync();
    expect(buttons[1].getAttribute('aria-selected')).toBe('true');
  });

  it('tells a hydration with other props from a client render', () => {
    const tabs = widgetFixtures.find((f) => f.name === 'tabs')!.payload;
    const { element } = hydrate(server.widgets.heading, { payload: tabs, static: true });
    expect(normalizeHtml(comments(element.innerHTML))).not.toBe(clientHtml({ payload: tabs, static: true }));
  });

  it('mounts instead of hydrating an empty mount element', () => {
    const element = document.createElement('div');
    element.innerHTML = '\n  ';
    document.body.appendChild(element);
    mounted.push(mountPage(element, { payload: pageFixture, static: true }));
    flushSync();
    expect(element.firstChild?.nodeType).not.toBe(3);
    expect(element.querySelector('.lpb-page')).not.toBeNull();
  });
});
