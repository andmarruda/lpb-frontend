import { Component, Input, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { expectedHtml, normalizeHtml, pageFixture, widgetFixtures } from '@andmarruda/lpb-conformance';
import { LpbPageComponent } from '../src/index';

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
  it.each(widgetFixtures.map((f) => [f.name, f.payload] as const))('%s matches the reference HTML', (_, payload) => {
    expect(pageHtml(render({ payload, static: true }))).toBe(normalizeHtml(expectedHtml(payload)));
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
