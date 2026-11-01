import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { expectedHtml, normalizeHtml, pageFixture, widgetFixtures } from '@andmarruda/lpb-conformance';
import { LpbPage } from '../src/lib/index.js';
import Custom from './Custom.svelte';

const mounted: Array<Record<string, any>> = [];
afterEach(() => { mounted.splice(0).forEach((c) => unmount(c)); document.body.innerHTML = ''; });

function render(props: Record<string, unknown>): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  mounted.push(mount(LpbPage, { target, props: props as any }));
  flushSync();
  return target;
}

// Svelte leaves hydration markers (<!---->) that normalizeHtml drops
const pageHtml = (container: HTMLElement) => normalizeHtml(container.querySelector('.lpb-page')!.outerHTML);

describe('@andmarruda/lpb-svelte conformance', () => {
  it.each(widgetFixtures.map((f) => [f.name, f.payload] as const))('%s matches the reference HTML', (_, payload) => {
    expect(pageHtml(render({ payload, static: true }))).toBe(normalizeHtml(expectedHtml(payload)));
  });

  it('matches the reference page and emits its styles', () => {
    const container = render({ payload: pageFixture, static: true });
    expect(pageHtml(container)).toBe(normalizeHtml(expectedHtml(pageFixture)));
    expect(container.querySelector('style')!.textContent).toContain('@media (max-width:767px)');
  });

  it('creates svg icons in the SVG namespace', () => {
    const icon = render({ payload: pageFixture, static: true }).querySelector('svg path')!;
    expect(icon.namespaceURI).toBe('http://www.w3.org/2000/svg');
  });
});

describe('LpbPage', () => {
  it('renders application components for their widgets', () => {
    const widget = render({ payload: pageFixture, components: { heading: Custom }, static: true }).querySelector('[data-lpb-widget="heading"]')!;
    expect(widget.className).toMatch(/^lpb-widget lpb-w-heading lpb-n-/);
    expect(normalizeHtml(widget.innerHTML)).toBe('<strong class="custom">Welcome!</strong>');
  });

  it('enhances interactive widgets after mounting', () => {
    const container = render({ payload: widgetFixtures.find((f) => f.name === 'tabs')!.payload });
    const buttons = container.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[1].click();
    expect(buttons[1].getAttribute('aria-selected')).toBe('true');
  });
});
