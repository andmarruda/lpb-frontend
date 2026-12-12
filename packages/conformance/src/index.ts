/**
 * Conformance fixtures: every renderer (React, Vue, Svelte, Angular) renders
 * these payloads and must produce the same normalised HTML as the core's
 * reference rendering.
 */
import { enhance, renderPage, renderToString, type Block, type Media, type PagePayload, type WidgetInstance } from '@andmarruda/lpb-core';
import { widgetDefinitions } from './widgets.generated.js';

export { widgetDefinitions };

/** A media record with its size and one responsive variant (ADR 27), so renderers write width, height, srcset and sizes. */
export function fixtureMedia(id: string | number): Media {
  return {
    id, url: `https://cdn.example/media/${id}.jpg`, mime_type: 'image/jpeg',
    meta: { alt: `Media ${id}`, width: 1600, height: 900, variants: [{ width: 480, url: `https://cdn.example/media/${id}-480.webp`, type: 'image/webp' }] },
  };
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

const widget = (n: number, name: string, config: Record<string, unknown>): WidgetInstance =>
  ({ id: id('F', n), widget: name, schema_version: 1, config: resolveFixtureMedia(config) as Record<string, unknown>, styles: [] });

/**
 * Payloads of the builder report fixes (ADR 24 to 28 of the Laravel
 * package): loading priority by position and responsive images, block
 * anchors, scene camera bounds, cover focus, stage alignment and caption
 * positions, social icons, linked boxes and the typing headline.
 */
export const featureFixtures: Array<{ name: string; payload: PagePayload }> = [
  {
    name: 'image priority, sizes and anchors',
    payload: payloadOf([
      { id: id('F', 1), type: 'flex', styles: [], widgets: [widget(2, 'nav-menu', { location: 'main' }), widget(3, 'image', { image: { $media: 1 } })], children: [] },
      {
        id: id('F', 4), type: 'flex', anchor: 'inicio', styles: [], children: [],
        widgets: [
          widget(5, 'image', { image: { $media: 2 }, sizes: '(max-width: 600px) 90vw, 600px' }),
          widget(6, 'gallery', { columns: 4, images: [{ image: { $media: 3 } }, { image: { $media: 4 } }] }),
          widget(7, 'image-carousel', { per_view: 2, slides: [{ image: { $media: 5 } }, { image: { $media: 6 } }, { image: { $media: 7 } }] }),
        ],
      },
      {
        id: id('F', 8), type: 'grid', anchor: 'contato', styles: [{ breakpoint: null, state: null, props: { 'grid-template-columns': 'repeat(3, 1fr)' } }], children: [],
        widgets: [widget(9, 'image', { image: { $media: 8 } }), widget(10, 'image', { image: { $media: 9 }, priority: 'high' }), widget(11, 'image-box', { image: { $media: 10 }, title: 'Card', link: { url: '/card' }, priority: 'low' })],
      },
    ], 'images'),
  },
  {
    name: 'scene authoring',
    payload: payloadOf([{
      id: id('F', 20), type: 'flex', styles: [], children: [],
      widgets: [
        widget(21, 'scene', {
          stage_align: 'bottom', camera: [{ at: 0, x: 0, zoom: 1 }, { at: 1, x: 60, y: -60, zoom: 2 }],
          captions: [{ text: '<p>Hello</p>', position: 'bottom', positions: [{ breakpoint: 'mobile', position: 'top' }] }],
          layers: [{ media: { $media: 1 }, depth: 1, placements: [{ fit: 'cover', focus_x: 30 }, { breakpoint: 'mobile', fit: 'cover', focus_x: 70, focus_y: 20 }] }, { media: { $media: 2 }, placements: [{ width: '40%' }] }],
        }),
        widget(22, 'scene', { camera_bounds: 'free', stage_align: 'center', camera: [{ at: 1, x: 60, zoom: 1.5 }], layers: [{ media: { $media: 3 } }] }),
        widget(23, 'scrollytelling', { steps: [{ image: { $media: 4 }, text: '<p>One</p>', placements: [{ fit: 'cover', focus_y: 10 }] }, { image: { $media: 5 }, text: '<p>Two</p>' }] }),
      ],
    }], 'scene'),
  },
  {
    name: 'widget fixes',
    payload: payloadOf([{
      id: id('F', 30), type: 'flex', styles: [], children: [],
      widgets: [
        widget(31, 'social-icons', { size: 28, items: ['facebook', 'x', 'instagram', 'linkedin', 'youtube', 'tiktok', 'github', 'whatsapp', 'telegram', 'pinterest', 'reddit', 'email', 'unknown'].map((network) => ({ network, url: 'https://example.com/' + network })) }),
        widget(32, 'icon-box', { icon: 'rocket', title: 'Linked', link: { url: '/linked' }, description: '<p>More <a href="/inner">inside</a></p>' }),
        widget(33, 'animated-headline', { before: 'We build', rotating: ['sites', 'online stores'], animation: 'typing', tag: 'h1' }),
        widget(34, 'heading', { text: 'Title', tag: 'h3' }),
        widget(35, 'text-path', { text: 'Around' }),
        widget(36, 'price-table', { heading: 'Pro', price: '12x R$ 99', offer_price: 1188, offer_currency: 'BRL' }),
      ],
    }], 'widgets'),
  },
];

/** A page for `#lpb-only` (ADR 24): the node shown alone, and the ids of the top-level blocks that must stay visible. */
export const onlyFixture = {
  payload: payloadOf([
    { id: id('O', 1), type: 'flex', styles: [], children: [], widgets: [widget(40, 'heading', { text: 'Header' })] },
    { id: id('O', 2), type: 'flex', styles: [], children: [], widgets: [widget(41, 'heading', { text: 'Shown' }), widget(42, 'image', { image: { $media: 1 } })] },
    { id: id('O', 3), type: 'flex', styles: [], children: [], widgets: [widget(43, 'heading', { text: 'Footer' })] },
  ], 'only'),
  /** The node to show: the second block's heading, so its whole block stays */
  node: id('F', 41),
  visible: [id('O', 2)],
};

/**
 * Top-level blocks a page shows after `#lpb-only` was applied: their
 * `data-lpb-block` ids, in order. Needs a DOM.
 */
export function visibleBlocks(root: ParentNode): string[] {
  return Array.from(root.querySelectorAll<HTMLElement>('.lpb-page > .lpb-block'))
    .filter((block) => block.style.display !== 'none')
    .map((block) => block.dataset.lpbBlock ?? '');
}

/**
 * Reference HTML of a payload enhanced with the core's behaviours (for
 * example under `#lpb-only`): what every renderer's page must look like
 * once mounted. Needs a DOM; the caller sets the URL hash first.
 */
export function expectedEnhancedHtml(payload: PagePayload): string {
  // The preview signals on <html> are put back, so the renderer under test sets them again
  const root = document.documentElement;
  const signals = ['data-lpb-ready', 'data-lpb-only-height', 'data-lpb-only-missing'].map((name) => [name, root.getAttribute(name)] as const);
  const host = document.createElement('div');
  document.body.appendChild(host);
  host.innerHTML = expectedHtml(payload);
  const page = host.querySelector('.lpb-page');
  const cleanup = enhance(page);
  const html = normalizeHtml(page!.outerHTML);
  cleanup();
  host.remove();
  for (const [name, value] of signals) {
    if (value === null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  }
  return html;
}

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
