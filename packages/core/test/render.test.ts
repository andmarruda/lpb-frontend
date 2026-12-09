import { describe, expect, it } from 'vitest';
import { builtInWidgets, formatNumber, renderPage, renderToString, renderWidget, type Block } from '../src/index.js';
import { instance, media, payload, widgets } from './helpers.js';

const render = (name: string, config: Record<string, unknown>) => renderToString(renderWidget(instance(name, config), { resolveMedia: media }));

describe('built-in widgets', () => {
  it('has a renderer for every widget of the Laravel library', () => {
    expect(widgets.length).toBe(50);
    expect(widgets.map((w) => w.name).filter((name) => !builtInWidgets[name])).toEqual([]);
  });

  it.each(widgets.map((w) => [w.name, w.example] as const))('%s renders its example', (name, example) => {
    const html = render(name, example as Record<string, unknown>);
    expect(html).toMatch(new RegExp(`^<div class="lpb-widget lpb-w-${name} lpb-n-[0-9a-z]+" data-lpb-widget="${name}">`));
    expect(html.length).toBeGreaterThan(`<div class="lpb-widget lpb-w-${name}"></div>`.length + 40);
  });

  it('escapes text and sanitises rich text', () => {
    expect(render('heading', { text: '<b>x</b>', tag: 'h1' })).toContain('<h1 class="lpb-heading">&lt;b&gt;x&lt;/b&gt;</h1>');
    expect(render('heading', { text: 'x', tag: 'script' })).toContain('<h2 class="lpb-heading">');
    expect(render('text', { content: '<p onclick="x()">Hi<script>alert(1)</script></p>' })).toContain('<div class="lpb-rich-text"><p>Hi</p></div>');
    expect(render('button', { text: 'Go', link: { url: 'javascript:alert(1)' } })).toContain('<button type="button"');
    expect(render('html', { code: '<em>trusted</em>' })).toContain('<div class="lpb-html"><em>trusted</em></div>');
  });

  it('renders links, media and options', () => {
    expect(render('button', { text: 'Go', link: { url: '/go', target: '_blank' }, variant: 'outline', size: 'lg' }))
      .toContain('<a href="/go" target="_blank" rel="noopener noreferrer" class="lpb-button lpb-button--outline lpb-button--lg">');
    expect(render('image', { image: { $media: 3 }, caption: 'Cap' })).toContain('<img src="https://cdn.example/3.jpg" alt="Image 3"');
    expect(render('image', { image: { id: 9, url: 'https://x/y.png', mime_type: 'image/png', meta: {} }, alt: 'Y' })).toContain('src="https://x/y.png" alt="Y"');
    expect(render('image', { image: null })).toMatch(/data-lpb-widget="image"><\/div>$/);
    expect(render('video', { source: 'youtube', url: 'https://youtu.be/abcdefghijk', autoplay: true, muted: true })).toContain('src="https://www.youtube-nocookie.com/embed/abcdefghijk?autoplay=1&amp;mute=1"');
    expect(render('video', { source: 'vimeo', url: 'https://vimeo.com/12345' })).toContain('https://player.vimeo.com/video/12345');
    expect(render('progress-bar', { percent: 150 })).toContain('aria-valuenow="100"');
    expect(render('star-rating', { rating: 3, scale: 5 })).toContain('aria-label="3 / 5"');
    expect(render('tabs', { items: [{ title: 'A' }, { title: 'B' }], active: 1 })).toMatch(/aria-selected="false"[^>]*>A<.*aria-selected="true"[^>]*>B</);
  });

  it('refuses unsafe media URLs and applies carousel defaults', () => {
    const evil = { id: 1, url: 'javascript:alert(1)', mime_type: 'image/png', meta: {} };
    expect(render('gallery', { images: [{ image: evil }] })).not.toContain('javascript:');
    expect(render('image', { image: evil })).not.toContain('javascript:');
    expect(render('slides', { slides: [{ heading: 'A' }, { heading: 'B' }] })).toContain('data-autoplay="1"');
    expect(render('testimonial-carousel', { items: [{ content: 'a' }, { content: 'b' }] })).toContain('data-interval="6000"');
    expect(render('media-carousel', { slides: [{ type: 'image', image: { $media: 1 } }] })).toContain('--lpb-per-view:3');
  });

  it('keeps unknown widgets and failing renderers from breaking the page', () => {
    expect(render('missing-widget', {})).toContain('data-lpb-missing');
    const page = renderToString(renderPage(payload([]), { renderers: { boom: () => { throw new Error('x'); } } }));
    expect(page).toBe('<div class="lpb-page"></div>');
    expect(render('boom', {})).toContain('data-lpb-missing');
  });
});

describe('renderPage', () => {
  const blocks: Block[] = [{
    id: '01JBAAAAAAAAAAAAAAAAAAAAAA', type: 'flex', styles: [], children: [
      { id: '01JBBBBBBBBBBBBBBBBBBBBBBB', type: 'grid', styles: [], children: [], widgets: [instance('spacer', { height: 10 })] },
    ], widgets: [instance('heading', { text: 'Hi' })],
  }];

  it('nests blocks with widgets first, then children', () => {
    const html = renderToString(renderPage(payload(blocks)));
    expect(html).toMatch(/^<div class="lpb-page"><div class="lpb-block lpb-block--flex lpb-n-01jbaaaaaaaaaaaaaaaaaaaaaa" data-lpb-block="01JBAAAAAAAAAAAAAAAAAAAAAA"><div class="lpb-widget lpb-w-heading/);
    expect(html.indexOf('lpb-w-heading')).toBeLessThan(html.indexOf('lpb-block--grid'));
  });

  it('turns application components into slots', () => {
    const html = renderToString(renderPage(payload(blocks), { components: ['heading'] }), (slot) => `<x-${slot.instance.widget}></x-${slot.instance.widget}>`);
    expect(html).toContain('<x-heading></x-heading>');
  });
});

describe('page language', () => {
  it('formats counter numbers in the language of the page', () => {
    expect(formatNumber(12500, true)).toBe('12,500');
    expect(formatNumber(12500, true, 'de-DE')).toBe('12.500');
    expect(formatNumber(1234.5, true, 'pt-BR')).toBe('1.234,5');
    expect(formatNumber(12500, false, 'de-DE')).toBe('12500');
    expect(formatNumber(12500, true, 'not a tag!')).toBe('12,500');
  });

  it('marks the page with its language and passes it to widgets', () => {
    const block = { ...payload([{ id: 'B1', type: 'flex', styles: [], widgets: [instance('counter', { start: 0, end: 12500 })], children: [] }]), locale: 'de-DE', dir: 'ltr' as const };
    const html = renderToString(renderPage(block));
    expect(html).toContain('<div class="lpb-page" lang="de-DE" dir="ltr">');
    expect(html).toContain('data-locale="de-DE"');
    expect(html).toContain('12.500');
    expect(renderToString(renderPage(payload([])))).toMatch(/^<div class="lpb-page">/);
  });
});
