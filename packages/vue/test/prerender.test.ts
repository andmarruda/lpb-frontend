import type { App } from 'vue';
import { defineComponent, h } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h as vnode, prerender as corePrerender, registerBehavior, type PagePayload } from '@andmarruda/lpb-core';
import { hiddenContentFixtures, missingTexts, normalizeHtml, pageFixture, payloadOf, featureFixtures, widgetFixtures } from '@andmarruda/lpb-conformance';
import { mountPage, type LpbPageProps } from '../src/index.js';
import { prerender } from '../src/server.js';

const apps: App[] = [];
afterEach(() => { apps.splice(0).forEach((app) => app.unmount()); document.body.innerHTML = ''; vi.restoreAllMocks(); });

/** Puts the server HTML in a mount element and hydrates it; returns Vue warnings and logged errors. */
function hydrate(html: string, props: LpbPageProps) {
  const element = document.createElement('div');
  element.id = 'lpb-app';
  element.innerHTML = html;
  document.body.appendChild(element);
  const page = element.querySelector('.lpb-page');
  const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  apps.push(mountPage(element, props));
  return { element, page, problems: [...warned.mock.calls, ...logged.mock.calls] };
}

const comments = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '');

describe('@andmarruda/lpb-vue prerender (ADR 23)', () => {
  it.each([...widgetFixtures, ...featureFixtures].map((f) => [f.name, f.payload] as const))('%s: server markup equals the core markup and hydrates as is', async (_, payload) => {
    const html = await prerender(payload, { static: true });
    expect(normalizeHtml(html)).toBe(normalizeHtml(corePrerender(payload)));

    const { element, page, problems } = hydrate(html, { payload, static: true });
    expect(problems).toEqual([]);
    // Hydrated, not replaced
    expect(element.querySelector('.lpb-page')).toBe(page);
    expect(normalizeHtml(comments(element.innerHTML))).toBe(normalizeHtml(html));
  });

  it.each(hiddenContentFixtures.map((f) => [f.name, f.payload, f.texts] as const))('%s: content hidden by interaction is in the server markup', async (_, payload, texts) => {
    expect(missingTexts(await prerender(payload), texts)).toEqual([]);
  });

  it('renders the application widget components on the server and hydrates them', async () => {
    const Heading = defineComponent({ props: ['config', 'instance'], setup: (props) => () => h('strong', { class: 'custom' }, `${props.config.text}!`) });
    const html = await prerender(pageFixture, { components: { heading: Heading } });
    expect(html).toContain('<strong class="custom">Welcome!</strong>');
    expect(html).toContain('@media (max-width:767px)');
    expect(hydrate(html, { payload: pageFixture, components: { heading: Heading } }).problems).toEqual([]);
  });

  it('attaches behaviours once after hydration', async () => {
    const init = vi.fn();
    registerBehavior('vue-probe', init);
    const renderers = { probe: () => vnode('div', { 'data-lpb': 'vue-probe' }) };
    const tabs = widgetFixtures.find((f) => f.name === 'tabs')!.payload.blocks[0];
    const payload: PagePayload = payloadOf([{ ...tabs, widgets: [...tabs.widgets, { id: '01JBPROBE00000000000000000', widget: 'probe', schema_version: 1, config: {}, styles: [] }] }]);

    const { element, problems } = hydrate(await prerender(payload, { renderers }), { payload, renderers });
    expect(problems).toEqual([]);
    expect(init).toHaveBeenCalledTimes(1);
    const buttons = element.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[1].click();
    expect(buttons[1].getAttribute('aria-selected')).toBe('true');
  });

  it('reports a mismatch when the client props differ from the server ones', async () => {
    const [a, b] = ['heading', 'tabs'].map((name) => widgetFixtures.find((f) => f.name === name)!.payload);
    expect(hydrate(await prerender(a, { static: true }), { payload: b, static: true }).problems.length).toBeGreaterThan(0);
  });

  it('renders instead of hydrating an empty mount element', () => {
    const element = document.createElement('div');
    element.innerHTML = '\n  ';
    document.body.appendChild(element);
    apps.push(mountPage(element, { payload: pageFixture, static: true }));
    expect(element.querySelector('.lpb-page')).not.toBeNull();
  });

  it('renders nothing without a payload', async () => {
    expect(await prerender(null)).toBe('');
  });
});
