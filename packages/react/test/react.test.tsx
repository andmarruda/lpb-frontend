import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectedHtml, normalizeHtml, pageFixture, expectedEnhancedHtml, featureFixtures, onlyFixture, visibleBlocks, widgetFixtures } from '@andmarruda/lpb-conformance';
import { LpbLive, LpbPage, styleObject } from '../src/index.js';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function mount(element: React.ReactElement): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(element));
  cleanups.push(() => act(() => root.unmount()));
  return container;
}

const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).forEach((c) => c()); document.body.innerHTML = ''; });

const pageHtml = (container: HTMLElement) => normalizeHtml(container.querySelector('.lpb-page')!.outerHTML);

describe('@andmarruda/lpb-react conformance', () => {
  it.each([...widgetFixtures, ...featureFixtures].map((f) => [f.name, f.payload] as const))('%s matches the reference HTML', (_, payload) => {
    expect(pageHtml(mount(<LpbPage payload={payload} static />))).toBe(normalizeHtml(expectedHtml(payload)));
  });

  it('matches the reference page and emits its styles', () => {
    const container = mount(<LpbPage payload={pageFixture} static />);
    expect(pageHtml(container)).toBe(normalizeHtml(expectedHtml(pageFixture)));
    expect(container.querySelector('style')!.textContent).toContain('@media (max-width:767px)');
  });

  it('shows one node alone under #lpb-only, as the core does (ADR 24)', () => {
    vi.stubGlobal('location', { hash: `#lpb-only=${onlyFixture.node}` });
    try {
      const expected = expectedEnhancedHtml(onlyFixture.payload);
      const container = mount(<LpbPage payload={onlyFixture.payload} />);
      expect(visibleBlocks(container)).toEqual(onlyFixture.visible);
      expect(pageHtml(container)).toBe(expected);
    } finally {
      vi.unstubAllGlobals();
      document.documentElement.removeAttribute('data-lpb-ready');
    }
  });

  it('renders on the server', () => {
    const html = renderToString(<LpbPage payload={pageFixture} />);
    expect(normalizeHtml(html.replace(/<style[^>]*>.*?<\/style>/s, ''))).toBe(normalizeHtml(expectedHtml(pageFixture)));
  });
});

describe('LpbPage', () => {
  it('renders application components for their widgets', () => {
    const Heading = ({ config }: { config: { text: string } }) => <strong className="custom">{config.text}!</strong>;
    const container = mount(<LpbPage payload={pageFixture} components={{ heading: Heading }} static />);
    const widget = container.querySelector('[data-lpb-widget="heading"]')!;
    expect(widget.className).toMatch(/^lpb-widget lpb-w-heading lpb-n-/);
    expect(widget.innerHTML).toBe('<strong class="custom">Welcome!</strong>');
  });

  it('enhances interactive widgets after mounting', () => {
    const tabs = widgetFixtures.find((f) => f.name === 'tabs')!.payload;
    const container = mount(<LpbPage payload={tabs} />);
    const buttons = container.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    act(() => buttons[1].click());
    expect(buttons[1].getAttribute('aria-selected')).toBe('true');
  });

  it('renders the fallback without a payload', () => {
    expect(mount(<LpbPage payload={null} fallback={<p>Loading</p>} />).innerHTML).toBe('<p>Loading</p>');
  });

  it('converts style strings', () => {
    expect(styleObject('font-size:12px; --lpb-x: 3;background-image:url("a;b")')).toMatchObject({ fontSize: '12px', '--lpb-x': '3' });
  });
});

describe('LpbLive', () => {
  // The player renders from timers, outside act()
  afterEach(() => { vi.unstubAllGlobals(); (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; });

  it('builds a finished tree in a frame, with narration', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    let ended = false;
    const container = mount(<LpbLive tree={pageFixture} frame="16:9" narrate={() => 'Building'} onEnd={() => { ended = true; }} />);
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = false;
    expect(container.querySelector('.lpb-live')!.getAttribute('data-frame')).toBe('16:9');
    expect(container.querySelector('.lpb-live-narration')!.getAttribute('aria-live')).toBe('polite');
    await vi.waitFor(() => expect(ended).toBe(true));
    expect(pageHtml(container)).toBe(normalizeHtml(expectedHtml(pageFixture)));
    expect(container.querySelector('.lpb-live-say')!.textContent).toBe('Building');
  });
});
