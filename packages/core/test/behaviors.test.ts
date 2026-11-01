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

  it('switches playlist videos, opens the off-canvas panel and tracks reading progress', () => {
    document.body.innerHTML = '<div class="lpb-page">'
      + renderToString(renderWidget(instance('video-playlist', { videos: [{ title: 'One', source: 'youtube', url: 'https://youtu.be/aaaaaaaaaaa' }, { title: 'Two', source: 'vimeo', url: 'https://vimeo.com/123' }] })))
      + renderToString(renderWidget(instance('off-canvas', { trigger_text: 'Menu', content: '<p>Panel</p>' })))
      + renderToString(renderWidget(instance('progress-tracker', { position: 'inline', show_percent: true })))
      + '</div>';
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open'); };
    enhance(document.body);

    expect(document.querySelector('.lpb-playlist__stage iframe')!.getAttribute('src')).toContain('youtube-nocookie.com/embed/aaaaaaaaaaa');
    (document.querySelectorAll<HTMLElement>('.lpb-playlist__item')[1]).click();
    expect(document.querySelector('.lpb-playlist__stage iframe')!.getAttribute('src')).toBe('https://player.vimeo.com/video/123');
    expect(document.querySelectorAll('.lpb-playlist__item')[1].getAttribute('aria-current')).toBe('true');

    (document.querySelector('[data-lpb-open]') as HTMLElement).click();
    expect(document.querySelector('dialog')!.hasAttribute('open')).toBe(true);
    (document.querySelector('[data-lpb-close]') as HTMLElement).click();
    expect(document.querySelector('dialog')!.hasAttribute('open')).toBe(false);

    expect(document.querySelector('.lpb-progress-tracker')!.getAttribute('aria-valuenow')).toMatch(/^\d+$/);
  });

  it('sends CSRF tokens only to same-origin form actions', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const head = '<meta name="csrf-token" content="secret">';
    for (const [action, sent] of [['/contact', true], ['https://forms.other.example/x', false]] as const) {
      document.head.innerHTML = head;
      document.body.innerHTML = `<div class="lpb-page">${renderToString(renderWidget(instance('form', { fields: [{ name: 'email', type: 'email' }], action })))}</div>`;
      const cleanup = enhance(document.body);
      document.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
      expect('X-CSRF-TOKEN' in fetch.mock.calls[0][1].headers, action).toBe(sent);
      fetch.mockClear();
      cleanup();
    }
    vi.unstubAllGlobals();
  });

  it('keeps the off-canvas panel open on keyboard clicks and gives colliding headings unique ids', () => {
    document.body.innerHTML = '<div class="lpb-page">'
      + renderToString(renderWidget(instance('off-canvas', { trigger_text: 'Menu', content: '<p><a href="/x">x</a></p>' })))
      + renderToString(renderWidget(instance('table-of-contents', { headings: ['h2'] })))
      + '<h2>Step 1</h2><h2>Step</h2><h2>Step</h2></div>';
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
    enhance(document.body);
    (document.querySelector('[data-lpb-open]') as HTMLElement).click();
    document.querySelector('dialog')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0, clientX: 0, clientY: 0 }));
    expect(document.querySelector('dialog')!.hasAttribute('open')).toBe(true);

    const ids = Array.from(document.querySelectorAll('h2')).map((h) => h.id);
    expect(new Set(ids).size).toBe(3);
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
