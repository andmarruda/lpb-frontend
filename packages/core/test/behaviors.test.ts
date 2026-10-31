import { afterEach, describe, expect, it, vi } from 'vitest';
import { enhance, readEmbeddedPayload, renderToString, renderWidget } from '../src/index.js';
import { instance } from './helpers.js';

function mount(widget: string, config: Record<string, unknown>): HTMLElement {
  document.body.innerHTML = `<div class="lpb-page">${renderToString(renderWidget(instance(widget, config)))}</div>`;
  return document.body.firstElementChild as HTMLElement;
}

afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

describe('enhance', () => {
  it('switches tabs with clicks and arrow keys', () => {
    const root = mount('tabs', { items: [{ title: 'A', content: '<p>a</p>' }, { title: 'B', content: '<p>b</p>' }] });
    const cleanup = enhance(root);
    const tabs = root.querySelectorAll<HTMLElement>('[role="tab"]');
    const panels = root.querySelectorAll<HTMLElement>('[role="tabpanel"]');

    tabs[1].click();
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect([panels[0].hidden, panels[1].hidden]).toEqual([true, false]);
    tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');

    cleanup();
    tabs[1].click();
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');
  });

  it('keeps one accordion item open unless multiple', () => {
    const root = mount('accordion', { items: [{ title: 'A' }, { title: 'B' }] });
    enhance(root);
    const items = root.querySelectorAll('details');
    items[1].open = true;
    items[1].dispatchEvent(new Event('toggle'));
    expect([items[0].open, items[1].open]).toEqual([false, true]);
  });

  it('counts down and shows the expired message', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
    const root = mount('countdown', { due: '2030-01-02T01:02:03Z', expired_message: 'Over' });
    enhance(root);
    const value = (unit: string) => root.querySelector(`[data-unit="${unit}"]`)!.textContent;
    expect([value('days'), value('hours'), value('minutes'), value('seconds')]).toEqual(['01', '01', '02', '03']);

    vi.advanceTimersByTime(90_123_000);
    expect(root.querySelector<HTMLElement>('.lpb-countdown__expired')!.hidden).toBe(false);
  });

  it('dismisses alerts, fills share links and builds the table of contents', () => {
    document.title = 'My page';
    document.body.innerHTML = '<div class="lpb-page">'
      + renderToString(renderWidget(instance('alert', { title: 'Hi', dismissible: true })))
      + renderToString(renderWidget(instance('share-buttons', { networks: [{ network: 'x' }] })))
      + renderToString(renderWidget(instance('table-of-contents', { headings: ['h2'] })))
      + '<h2>First section</h2><h2>First section</h2></div>';
    enhance(document.body);

    (document.querySelector('[data-lpb-dismiss]') as HTMLElement).click();
    expect((document.querySelector('.lpb-alert') as HTMLElement).hidden).toBe(true);
    expect((document.querySelector('.lpb-share__link') as HTMLAnchorElement).href).toContain('text=My%20page');
    expect(Array.from(document.querySelectorAll('.lpb-toc a')).map((a) => a.getAttribute('href'))).toEqual(['#first-section', '#first-section-2']);
  });

  it('does not enhance twice and is a no-op without a root', () => {
    const root = mount('tabs', { items: [{ title: 'A' }] });
    enhance(root);
    enhance(root);
    expect(root.querySelector<HTMLElement>('[data-lpb]')!.dataset.lpbEnhanced).toBe('1');
    expect(enhance(null)).toBeTypeOf('function');
  });

  it('reads the payload embedded by @lpbPayload', () => {
    document.body.innerHTML = '<script type="application/json" id="lpb-page">{"format_version":1,"blocks":[]}</script>';
    expect(readEmbeddedPayload()?.format_version).toBe(1);
    document.body.innerHTML = '';
    expect(readEmbeddedPayload()).toBeNull();
  });
});
