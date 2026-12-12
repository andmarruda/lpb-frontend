import { Component, Input, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectedHtml, normalizeHtml, pageFixture, expectedEnhancedHtml, featureFixtures, onlyFixture, visibleBlocks, widgetFixtures } from '@andmarruda/lpb-conformance';
import { LpbLiveComponent, LpbPageComponent, prerender } from '../src/index';
import { prerender as corePrerender } from '@andmarruda/lpb-core';

@Component({ selector: 'test-heading', standalone: true, template: '<strong class="custom">{{ config.text }}!</strong>' })
class HeadingComponent {
  @Input() config: any;
  @Input() instance: any;
}

function render(inputs: Record<string, unknown>): HTMLElement {
  TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  const fixture = TestBed.createComponent(LpbPageComponent);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  document.body.appendChild(fixture.nativeElement);
  return fixture.nativeElement;
}

afterEach(() => { TestBed.resetTestingModule(); document.body.innerHTML = ''; });

const pageHtml = (host: HTMLElement) => normalizeHtml(host.querySelector('.lpb-page')!.outerHTML);

describe('@andmarruda/lpb-angular conformance', () => {
  it.each([...widgetFixtures, ...featureFixtures].map((f) => [f.name, f.payload] as const))('%s matches the reference HTML', (_, payload) => {
    expect(pageHtml(render({ payload, static: true }))).toBe(normalizeHtml(expectedHtml(payload)));
  });

  it('shows one node alone under #lpb-only, as the core does (ADR 24)', () => {
    vi.stubGlobal('location', { hash: `#lpb-only=${onlyFixture.node}` });
    try {
      const expected = expectedEnhancedHtml(onlyFixture.payload);
      const host = render({ payload: onlyFixture.payload });
      expect(visibleBlocks(host)).toEqual(onlyFixture.visible);
      expect(pageHtml(host)).toBe(expected);
    } finally {
      vi.unstubAllGlobals();
      document.documentElement.removeAttribute('data-lpb-ready');
    }
  });

  it('matches the reference page and emits its styles', () => {
    const host = render({ payload: pageFixture, static: true });
    expect(pageHtml(host)).toBe(normalizeHtml(expectedHtml(pageFixture)));
    expect(host.querySelector('style')!.textContent).toContain('@media (max-width:767px)');
    expect(host.querySelector('svg path')!.namespaceURI).toBe('http://www.w3.org/2000/svg');
  });
});

describe('LpbPageComponent', () => {
  it('renders application components for their widgets', () => {
    const widget = render({ payload: pageFixture, components: { heading: HeadingComponent }, static: true }).querySelector('[data-lpb-widget="heading"]')!;
    expect(widget.className).toMatch(/^lpb-widget lpb-w-heading lpb-n-/);
    expect(widget.querySelector('strong.custom')!.textContent).toBe('Welcome!');
  });

  it('enhances interactive widgets after the view is ready', () => {
    const host = render({ payload: widgetFixtures.find((f) => f.name === 'tabs')!.payload });
    const buttons = host.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[1].click();
    expect(buttons[1].getAttribute('aria-selected')).toBe('true');
  });

  it('renders nothing without a payload', () => {
    expect(render({ payload: null }).innerHTML).toBe('');
  });
});

describe('LpbLiveComponent', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('builds a finished tree in a frame, with narration', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(LpbLiveComponent);
    let ended = false;
    fixture.componentInstance.end.subscribe(() => { ended = true; });
    fixture.componentRef.setInput('tree', pageFixture);
    fixture.componentRef.setInput('frame', '16:9');
    fixture.componentRef.setInput('narrate', () => 'Building');
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('.lpb-live')!.getAttribute('data-frame')).toBe('16:9');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(ended).toBe(true);
    });
    fixture.detectChanges();
    expect(pageHtml(host)).toBe(normalizeHtml(expectedHtml(pageFixture)));
    expect(host.querySelector('.lpb-live-say')!.textContent).toBe('Building');
  });
});

describe('prerender (ADR 23)', () => {
  it('is the core prerender, and the component replaces prerendered markup with the same page', () => {
    expect(prerender).toBe(corePrerender);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(LpbPageComponent);
    fixture.nativeElement.innerHTML = prerender(pageFixture);
    fixture.componentRef.setInput('payload', pageFixture);
    fixture.componentRef.setInput('static', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.lpb-page')).toHaveLength(1);
    expect(normalizeHtml(fixture.nativeElement.innerHTML)).toBe(normalizeHtml(prerender(pageFixture)));
  });
});
