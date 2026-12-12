import { act } from 'react';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, prerender as corePrerender, registerBehavior, type PagePayload } from '@andmarruda/lpb-core';
import { hiddenContentFixtures, missingTexts, normalizeHtml, pageFixture, payloadOf, featureFixtures, widgetFixtures } from '@andmarruda/lpb-conformance';
import { mountPage, type LpbPageProps } from '../src/index.js';
import { prerender } from '../src/server.js';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];
afterEach(() => { roots.splice(0).forEach((root) => act(() => root.unmount())); document.body.innerHTML = ''; vi.restoreAllMocks(); });

/** Puts the server HTML in a mount element and hydrates it; returns hydration errors and logged errors. */
function hydrate(html: string, props: LpbPageProps) {
  const element = document.createElement('div');
  element.id = 'lpb-app';
  element.innerHTML = html;
  document.body.appendChild(element);
  const page = element.querySelector('.lpb-page');
  const errors: unknown[] = [];
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  act(() => { roots.push(mountPage(element, props, { onRecoverableError: (error) => errors.push(error) })); });
  return { element, page, errors, logged: logged.mock.calls };
}

describe('@andmarruda/lpb-react prerender (ADR 23)', () => {
  it.each([...widgetFixtures, ...featureFixtures].map((f) => [f.name, f.payload] as const))('%s: server markup equals the core markup and hydrates as is', (_, payload) => {
    const html = prerender(payload, { static: true });
    expect(normalizeHtml(html)).toBe(normalizeHtml(corePrerender(payload)));

    const { element, page, errors, logged } = hydrate(html, { payload, static: true });
    expect(errors).toEqual([]);
    expect(logged).toEqual([]);
    // Hydrated, not replaced: the server's element is kept and the markup is unchanged
    expect(element.querySelector('.lpb-page')).toBe(page);
    expect(normalizeHtml(element.innerHTML)).toBe(normalizeHtml(html));
  });

  it.each(hiddenContentFixtures.map((f) => [f.name, f.payload, f.texts] as const))('%s: content hidden by interaction is in the server markup', (_, payload, texts) => {
    expect(missingTexts(prerender(payload), texts)).toEqual([]);
  });

  it('renders the application widget components on the server and hydrates them', () => {
    const Heading = ({ config }: { config: { text: string } }) => <strong className="custom">{config.text}!</strong>;
    const html = prerender(pageFixture, { components: { heading: Heading } });
    expect(html).toContain('<strong class="custom">Welcome<!-- -->!</strong>');
    expect(html).toContain('@media (max-width:767px)');
    const { errors, logged } = hydrate(html, { payload: pageFixture, components: { heading: Heading } });
    expect(errors).toEqual([]);
    expect(logged).toEqual([]);
  });

  it('attaches behaviours once after hydration', () => {
    const init = vi.fn();
    registerBehavior('react-probe', init);
    const renderers = { probe: () => h('div', { 'data-lpb': 'react-probe' }) };
    const tabs = widgetFixtures.find((f) => f.name === 'tabs')!.payload.blocks[0];
    const payload: PagePayload = payloadOf([{ ...tabs, widgets: [...tabs.widgets, { id: '01JBPROBE00000000000000000', widget: 'probe', schema_version: 1, config: {}, styles: [] }] }]);

    const { element, errors } = hydrate(prerender(payload, { renderers }), { payload, renderers });
    expect(errors).toEqual([]);
    expect(init).toHaveBeenCalledTimes(1);
    const buttons = element.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    act(() => buttons[1].click());
    expect(buttons[1].getAttribute('aria-selected')).toBe('true');
    expect(element.querySelectorAll('[role="tabpanel"]')[1].hasAttribute('hidden')).toBe(false);
  });

  it('renders instead of hydrating an empty mount element', () => {
    const element = document.createElement('div');
    element.innerHTML = '\n  ';
    document.body.appendChild(element);
    act(() => { roots.push(mountPage(element, { payload: pageFixture, static: true })); });
    expect(element.querySelector('.lpb-page')).not.toBeNull();
    expect(element.firstChild?.nodeName).toBe('STYLE');
  });

  it('reports a mismatch when the client props differ from the server ones', () => {
    const [a, b] = ['heading', 'tabs'].map((name) => widgetFixtures.find((f) => f.name === name)!.payload);
    const { errors, logged } = hydrate(prerender(a, { static: true }), { payload: b, static: true });
    expect(errors.length + logged.length).toBeGreaterThan(0);
  });

  it('renders nothing without a payload', () => {
    expect(prerender(null)).toBe('');
  });
});
