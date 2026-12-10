/**
 * Conformance fixtures: every renderer (React, Vue, Svelte, Angular) renders
 * these payloads and must produce the same normalised HTML as the core's
 * reference rendering.
 */
import { renderPage, renderToString, type Block, type Media, type PagePayload, type WidgetInstance } from '@andmarruda/lpb-core';
import { widgetDefinitions } from './widgets.generated.js';

export { widgetDefinitions };

export function fixtureMedia(id: string | number): Media {
  return { id, url: `https://cdn.example/media/${id}.jpg`, mime_type: 'image/jpeg', meta: { alt: `Media ${id}` } };
}

/** Replaces {"$media": id} (and {"$media": id, "part": name}, ADR 18) with resolved media records, as delivery payloads have them. */
export function resolveFixtureMedia(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(resolveFixtureMedia);
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    const keys = Object.keys(object);
    if ('$media' in object && keys.every((key) => key === '$media' || key === 'part')) {
      return fixtureMedia(typeof object.part === 'string' ? `${object.$media}-${object.part}` : (object.$media as string | number));
    }
    return Object.fromEntries(Object.entries(object).map(([key, item]) => [key, resolveFixtureMedia(item)]));
  }
  return value;
}

const id = (prefix: string, n: number) => `01JB${prefix}${String(n).padStart(21, '0')}`;

export function payloadOf(blocks: Block[], slug = 'fixture'): PagePayload {
  return {
    format_version: 1,
    page: { id: '00000000-0000-0000-0000-000000000001', slug, title: 'Fixture', seo: { title: 'Fixture' }, metatags: [] },
    template: null,
    revision_id: '01JBREVISION00000000000000',
    design_version: 1,
    blocks,
  };
}

/** One payload per built-in widget, rendering its example. */
export const widgetFixtures: Array<{ name: string; payload: PagePayload }> = widgetDefinitions.map((definition, n) => {
  const widget: WidgetInstance = { id: id('W', n), widget: definition.name, schema_version: definition.version, config: resolveFixtureMedia(definition.example) as Record<string, unknown>, styles: [] };
  return { name: definition.name, payload: payloadOf([{ id: id('B', n), type: 'flex', styles: [], widgets: [widget], children: [] }], definition.name) };
});

/** A page with nested flex and grid blocks, styles, a missing widget and several widgets. */
export const pageFixture: PagePayload = payloadOf([
  {
    id: id('P', 1), type: 'flex',
    styles: [{ breakpoint: null, state: null, props: { gap: '24px', 'flex-direction': 'column' } }, { breakpoint: 'mobile', state: null, props: { gap: '12px' } }],
    widgets: [
      { id: id('P', 2), widget: 'heading', schema_version: 1, config: { text: 'Welcome', tag: 'h1', align: 'center' }, styles: [{ breakpoint: null, state: 'hover', props: { color: { $var: 'color-primary' } } }] },
      { id: id('P', 3), widget: 'unknown-widget', schema_version: 1, config: {}, styles: [] },
    ],
    children: [
      {
        id: id('P', 4), type: 'grid', styles: [{ breakpoint: null, state: null, props: { 'grid-template-columns': 'repeat(3, 1fr)' } }],
        widgets: [
          { id: id('P', 5), widget: 'icon-box', schema_version: 1, config: { icon: 'rocket', title: 'Fast', description: '<p>Quick <script>x</script></p>' }, styles: [] },
          { id: id('P', 6), widget: 'button', schema_version: 1, config: { text: 'Start', link: { url: '/start' } }, styles: [] },
        ],
        children: [],
      },
    ],
  },
], 'page');

/** Reference HTML of a payload (renderers must match it after normalizeHtml). */
export function expectedHtml(payload: PagePayload): string {
  return renderToString(renderPage(payload));
}

/**
 * Comparable HTML: attributes sorted, boolean attributes without values,
 * style declarations normalised, comments and whitespace between tags removed.
 * Needs a DOM (browser or jsdom).
 */
export function normalizeHtml(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  return serialize(template.content);
}

function serialize(node: Node): string {
  let out = '';
  node.childNodes.forEach((child) => {
    if (child.nodeType === 3) {
      const text = (child.textContent ?? '').replace(/\s+/g, ' ');
      if (text.trim() !== '') out += escape(text);
    } else if (child.nodeType === 1) {
      const element = child as Element;
      const tag = element.tagName.toLowerCase();
      const attrs = Array.from(element.attributes)
        .map((attr) => [attr.name.toLowerCase(), attr.name === 'style' ? normalizeStyle(element, attr.value) : attr.value] as const)
        // xmlns is implied by the parser; some renderers spell it out
        .filter(([name, value]) => !(name === 'style' && value === '') && name !== 'xmlns')
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, value]) => (value === '' && BOOLEAN.has(name) ? ` ${name}` : ` ${name}="${escape(value)}"`))
        .join('');
      const inner = tag === 'template' ? serialize((element as HTMLTemplateElement).content) : serialize(element);
      out += VOID.has(tag) ? `<${tag}${attrs}>` : `<${tag}${attrs}>${inner}</${tag}>`;
    }
  });
  return out;
}

const BOOLEAN = new Set(['hidden', 'open', 'disabled', 'required', 'controls', 'autoplay', 'muted', 'loop', 'playsinline', 'allowfullscreen', 'novalidate', 'checked', 'selected', 'readonly', 'multiple']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

// Through the CSSOM, so colours and spacing are spelled alike whichever way the style was set
function normalizeStyle(element: Element, style: string): string {
  const css = (element as HTMLElement).style?.cssText || style;
  return css.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
    const at = d.indexOf(':');
    return `${d.slice(0, at).trim().toLowerCase()}:${d.slice(at + 1).trim()}`;
  }).join(';');
}

function escape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const plain = (html: unknown): string[] => (typeof html === 'string' ? html.replace(/<[^>]*>/g, ' ').split(/\s{2,}/).map((t) => t.trim()).filter(Boolean) : []);
const strings = (...values: unknown[]): string[] => values.flatMap((value) => (typeof value === 'string' && value !== '' ? [value] : []));

/**
 * Text a widget shows only after an interaction or as time passes (closed
 * panels, other tabs, later slides, off-canvas content, the back of a flip
 * box, scene captions, later scrollytelling steps). It must be in the
 * prerendered markup (ADR 23), hidden with `hidden` or CSS, not left out.
 */
const HIDDEN_CONTENT: Record<string, (example: any) => string[]> = {
  accordion: (c) => c.items.flatMap((item: any) => [...strings(item.title), ...plain(item.content)]),
  toggle: (c) => c.items.flatMap((item: any) => [...strings(item.title), ...plain(item.content)]),
  tabs: (c) => c.items.flatMap((item: any) => [...strings(item.title), ...plain(item.content)]),
  'image-carousel': (c) => c.slides.map((slide: any) => `Media ${slide.image.$media}`),
  'media-carousel': (c) => c.slides.flatMap((slide: any) => [...strings(slide.caption), slide.image ? `Media ${slide.image.$media}` : 'Video']),
  slides: (c) => c.slides.flatMap((slide: any) => strings(slide.heading, slide.description, slide.button_text)),
  'testimonial-carousel': (c) => c.items.flatMap((item: any) => strings(item.content, item.name)),
  'off-canvas': (c) => [...strings(c.title), ...plain(c.content)],
  'flip-box': (c) => strings(c.back_title, c.back_description),
  hotspot: (c) => c.spots.flatMap((spot: any) => strings(spot.label, spot.content)),
  scene: (c) => [...strings(c.label), ...c.captions.flatMap((caption: any) => plain(caption.text))],
  scrollytelling: (c) => c.steps.flatMap((step: any) => plain(step.text)),
  'animated-headline': (c) => strings(...c.rotating),
  'video-playlist': (c) => c.videos.flatMap((video: any) => strings(video.title)),
};

/** Library widget fixtures with content hidden by interaction, and the texts the markup must contain. */
export const hiddenContentFixtures: Array<{ name: string; payload: PagePayload; texts: string[] }> = widgetFixtures
  .filter((fixture) => fixture.name in HIDDEN_CONTENT)
  .map((fixture) => ({ ...fixture, texts: HIDDEN_CONTENT[fixture.name](widgetDefinitions.find((d) => d.name === fixture.name)!.example) }));

/**
 * Text of markup as a crawler reads it without running scripts: tags
 * dropped (attribute values such as alt and aria-label kept), entities
 * decoded, whitespace collapsed. Needs no DOM.
 */
export function markupText(html: string): string {
  const attributes = [...html.matchAll(/\s(?:alt|aria-label|title)="([^"]*)"/g)].map((match) => match[1]);
  return decode([html.replace(/<style[^>]*>[\s\S]*?<\/style>/g, ' ').replace(/<[^>]*>/g, ' '), ...attributes].join(' ')).replace(/\s+/g, ' ').trim();
}

function decode(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (_, entity: string) => {
    const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    if (entity[0] !== '#') return named[entity.toLowerCase()];
    return String.fromCodePoint(entity[1] === 'x' || entity[1] === 'X' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10));
  });
}

/** Texts of `texts` missing from the markup (empty when all are present). */
export function missingTexts(html: string, texts: string[]): string[] {
  const text = markupText(html);
  return texts.filter((expected) => !text.includes(expected.replace(/\s+/g, ' ').trim()));
}
