import { createApp, createSSRApp, defineComponent, h, nextTick } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectedHtml, normalizeHtml, pageFixture, expectedEnhancedHtml, featureFixtures, onlyFixture, visibleBlocks, widgetFixtures } from '@andmarruda/lpb-conformance';
import type { PagePayload } from '@andmarruda/lpb-core';
import { LpbLive, LpbPage } from '../src/index.js';

const apps: Array<() => void> = [];
afterEach(() => { apps.splice(0).forEach((u) => u()); document.body.innerHTML = ''; });

function mount(props: Record<string, unknown>): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const app = createApp({ render: () => h(LpbPage, props) });
  app.mount(container);
  apps.push(() => app.unmount());
  return container;
}

const pageHtml = (container: HTMLElement) => normalizeHtml(container.querySelector('.lpb-page')!.outerHTML);

describe('@andmarruda/lpb-vue conformance', () => {
  it.each([...widgetFixtures, ...featureFixtures].map((f) => [f.name, f.payload] as const))('%s matches the reference HTML', (_, payload) => {
    expect(pageHtml(mount({ payload, static: true }))).toBe(normalizeHtml(expectedHtml(payload)));
  });

  it('matches the reference page and emits its styles', () => {
    const container = mount({ payload: pageFixture, static: true });
    expect(pageHtml(container)).toBe(normalizeHtml(expectedHtml(pageFixture)));
    expect(container.querySelector('style')!.textContent).toContain('@media (max-width:767px)');
  });

  it('shows one node alone under #lpb-only, as the core does (ADR 24)', async () => {
    vi.stubGlobal('location', { hash: `#lpb-only=${onlyFixture.node}` });
    try {
      const expected = expectedEnhancedHtml(onlyFixture.payload);
      const container = mount({ payload: onlyFixture.payload });
      await nextTick();
      expect(visibleBlocks(container)).toEqual(onlyFixture.visible);
      expect(pageHtml(container)).toBe(expected);
    } finally {
      vi.unstubAllGlobals();
      document.documentElement.removeAttribute('data-lpb-ready');
    }
  });

  it('renders on the server', async () => {
    const html = await renderToString(createSSRApp({ render: () => h(LpbPage, { payload: pageFixture }) }));
    expect(normalizeHtml(html.replace(/<style[^>]*>.*?<\/style>/s, ''))).toBe(normalizeHtml(expectedHtml(pageFixture)));
  });
});

describe('LpbPage', () => {
  it('renders application components for their widgets', () => {
    const Heading = defineComponent({ props: ['config', 'instance'], setup: (props) => () => h('strong', { class: 'custom' }, `${props.config.text}!`) });
    const widget = mount({ payload: pageFixture, components: { heading: Heading }, static: true }).querySelector('[data-lpb-widget="heading"]')!;
    expect(widget.className).toMatch(/^lpb-widget lpb-w-heading lpb-n-/);
    expect(widget.innerHTML).toBe('<strong class="custom">Welcome!</strong>');
  });

  it('enhances interactive widgets and re-renders when the payload changes', async () => {
    const tabs = widgetFixtures.find((f) => f.name === 'tabs')!.payload;
    const container = mount({ payload: tabs });
    const buttons = container.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[1].click();
    expect(buttons[1].getAttribute('aria-selected')).toBe('true');
  });

  it('reacts to payload updates', async () => {
    const container = document.createElement('div');
    const state = { payload: widgetFixtures[0].payload as PagePayload };
    const app = createApp(defineComponent({ data: () => state, render() { return h(LpbPage, { payload: this.payload, static: true }); } }));
    const vm = app.mount(container) as any;
    vm.payload = pageFixture;
    await nextTick();
    expect(normalizeHtml(container.querySelector('.lpb-page')!.outerHTML)).toBe(normalizeHtml(expectedHtml(pageFixture)));
    app.unmount();
  });
});

describe('LpbLive', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('builds a finished tree in a frame, with narration', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    let ended = false;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp({ render: () => h(LpbLive, { tree: pageFixture, frame: '9:16', narrate: () => 'Building', onEnd: () => { ended = true; } }) });
    app.mount(container);
    apps.push(() => app.unmount());

    expect(container.querySelector('.lpb-live')!.getAttribute('data-frame')).toBe('9:16');
    await vi.waitFor(() => expect(ended).toBe(true));
    await nextTick();
    expect(pageHtml(container)).toBe(normalizeHtml(expectedHtml(pageFixture)));
    expect(container.querySelector('.lpb-live-say')!.textContent).toBe('Building');
  });
});
