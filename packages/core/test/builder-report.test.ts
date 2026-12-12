/**
 * Builder report fixes: one-node previews (ADR 24), scene authoring (ADR 25),
 * widget fixes (ADR 26), image loading and variants (ADR 27) and block
 * anchors (ADR 28).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  enhance, previewOnly, renderPage, renderToString, renderWidget, sceneCameraState, sceneCss, scrollytellingCss, treeCss, variantsCss,
  type Block, type Media, type WidgetInstance,
} from '../src/index.js';
import { instance, media } from './helpers.js';

const css = readFileSync(resolve(process.cwd(), 'styles.css'), 'utf8');
const BREAKPOINTS = { desktop: null, tablet: 1024, mobile: 767 };

const sized = (id: number, variants = true): Media => ({
  id, url: `https://cdn.example/${id}.jpg`, mime_type: 'image/jpeg',
  meta: {
    alt: `Image ${id}`, width: 1600, height: 900,
    ...(variants ? { variants: [{ width: 960, url: `https://cdn.example/${id}-960.webp`, type: 'image/webp' }, { width: 480, url: `https://cdn.example/${id}-480.webp`, type: 'image/webp' }] } : {}),
  },
});

let n = 0;
const block = (widgets: WidgetInstance[], extra: Partial<Block> = {}): Block => ({ id: `01JCBLOCK${String(++n).padStart(17, '0')}`, type: 'flex', styles: [], widgets, children: [], ...extra });
const page = (blocks: Block[]) => renderToString(renderPage({ blocks }, { resolveMedia: (id) => sized(Number(id)) }));
const imgs = (html: string) => html.match(/<img [^>]*>/g) ?? [];

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  for (const name of ['data-lpb-ready', 'data-lpb-only-height', 'data-lpb-only-missing']) document.documentElement.removeAttribute(name);
});

describe('camera bounds (ADR 25)', () => {
  const at = (x: number, y: number, zoom: number) => [{ at: 0, x, y, zoom }];

  it('keeps the camera on the stage at zoom 1, 2 and 4', () => {
    expect(sceneCameraState(at(30, -30, 1), 0)).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(sceneCameraState(at(30, -30, 2), 0)).toEqual({ x: 25, y: -25, zoom: 2 });
    expect(sceneCameraState(at(10, -20, 2), 0)).toEqual({ x: 10, y: -20, zoom: 2 });
    expect(sceneCameraState(at(60, -60, 4), 0)).toEqual({ x: 37.5, y: -37.5, zoom: 4 });
    // Zoomed out, the band shows anyway: the camera stays centred
    expect(sceneCameraState(at(20, 20, 0.5), 0)).toEqual({ x: 0, y: 0, zoom: 0.5 });
  });

  it('clamps the interpolated camera, and free does not clamp', () => {
    const camera = [{ at: 0, x: 0, zoom: 1 }, { at: 1, x: 40, zoom: 2, easing: 'linear' }];
    expect(sceneCameraState(camera, 1)).toEqual({ x: 25, y: 0, zoom: 2 });
    expect(sceneCameraState(camera, 1, 'free')).toEqual({ x: 40, y: 0, zoom: 2 });
    expect(sceneCameraState(at(30, -30, 1), 0, 'free')).toEqual({ x: 30, y: -30, zoom: 1 });
  });

  it('renders the clamped still frame and marks free scenes for the behaviour', () => {
    const layer = { media: { $media: 1 }, depth: 0 };
    const stage = renderToString(renderWidget(instance('scene', { camera: at(-60, 0, 1.25), layers: [layer] }), { resolveMedia: media }));
    // zoom 1.25: at most 10% from the middle
    expect(stage).toContain('transform:scale(1.25) translate(10cqw, 0cqh)');
    expect(stage).not.toContain('data-camera-bounds');
    const free = renderToString(renderWidget(instance('scene', { camera: at(-60, 0, 1.25), camera_bounds: 'free', layers: [layer] }), { resolveMedia: media }));
    expect(free).toContain('transform:scale(1.25) translate(60cqw, 0cqh)');
    expect(free).toContain('data-camera-bounds="free"');
  });
});

describe('cover focus (ADR 25)', () => {
  const placements = [
    { anchor: 'bottom', fit: 'cover' },
    { breakpoint: 'mobile', fit: 'cover', focus_x: 30, focus_y: 60 },
    { breakpoint: 'tablet', fit: 'contain', width: '50%', focus_x: 10 },
  ];

  it('becomes the object-position of a cover placement, per breakpoint', () => {
    const scene = sceneCss('.x', { layers: [{ placements }] }, BREAKPOINTS);
    // Without focus, the anchor keeps cropping as before
    expect(scene).toContain('.x .lpb-scene__layer[data-layer="0"]{--lpb-scene-ax:50%;--lpb-scene-ay:100%;--lpb-scene-ox:0px;--lpb-scene-oy:0px;--lpb-scene-w:100%;--lpb-scene-h:100%;--lpb-scene-fit:cover;--lpb-scene-pos:50% 100%}');
    expect(scene).toContain('@media (max-width:767px){.x .lpb-scene__layer[data-layer="0"]{--lpb-scene-ax:50%;--lpb-scene-ay:50%;--lpb-scene-ox:0px;--lpb-scene-oy:0px;--lpb-scene-w:100%;--lpb-scene-h:100%;--lpb-scene-fit:cover;--lpb-scene-pos:30% 60%}}');
    // Focus does nothing with contain
    expect(scene).toContain('--lpb-scene-fit:contain;--lpb-scene-pos:50% 50%}');
    expect(css).toContain('object-position: var(--lpb-scene-pos, var(--lpb-scene-ax, 50%) var(--lpb-scene-ay, 50%))');
  });

  it('applies to scrollytelling media, which share placements', () => {
    const scrolly = scrollytellingCss('.x', { steps: [{ placements: [{ fit: 'cover', focus_x: 120, focus_y: '25' }] }] }, BREAKPOINTS);
    expect(scrolly).toContain('--lpb-scrolly-fit:cover;--lpb-scrolly-pos:100% 25%}');
    expect(css).toContain('object-position: var(--lpb-scrolly-pos, var(--lpb-scrolly-ax, 50%) var(--lpb-scrolly-ay, 50%))');
  });
});

describe('stage alignment and caption positions (ADR 25)', () => {
  const layers = [{ media: { $media: 1 } }];

  it('marks a scene whose stage is not aligned to the top', () => {
    const render = (config: Record<string, unknown>) => renderToString(renderWidget(instance('scene', { layers, ...config }), { resolveMedia: media }));
    expect(render({})).not.toContain('lpb-scene--align');
    expect(render({ stage_align: 'top' })).not.toContain('lpb-scene--align');
    expect(render({ stage_align: 'center' })).toContain('class="lpb-scene lpb-scene--scroll lpb-scene--align-center"');
    expect(render({ stage_align: 'bottom' })).toContain('lpb-scene--align-bottom');
    expect(render({ stage_align: 'middle' })).not.toContain('lpb-scene--align');
    expect(css).toContain('.lpb-scene--align-center[data-lpb-mode="scroll"] > .lpb-scene__stage { top: max(0px, calc((100vh - var(--lpb-scene-height, 100vh)) / 2)); }');
    expect(css).toContain('.lpb-scene--align-bottom[data-lpb-mode="scroll"] > .lpb-scene__stage { top: max(0px, calc(100vh - var(--lpb-scene-height, 100vh))); }');
  });

  it('moves captions per breakpoint', () => {
    const captions = [
      { text: '', positions: [{ breakpoint: 'mobile', position: 'top' }] },
      {
        text: '<p>A</p>', position: 'bottom', positions: [
          { breakpoint: 'mobile', position: 'top-left' }, { breakpoint: 'mobile', position: 'center' },
          { breakpoint: 'tablet', position: 'right' }, { breakpoint: 'watch', position: 'top' }, { breakpoint: 'desktop', position: 'nowhere' },
        ],
      },
    ];
    const out = sceneCss('.x', { layers, captions }, BREAKPOINTS);
    // The caption without text is not rendered, so the second one is caption 0; one entry per breakpoint
    expect(out).toBe(
      '@media (max-width:1024px){.x .lpb-scene__caption[data-caption="0"]{left:auto;right:0;top:50%;bottom:auto;translate:0 -50%}}'
      + '@media (max-width:767px){.x .lpb-scene__caption[data-caption="0"]{left:0;right:auto;top:0;bottom:auto;translate:0 0}}',
    );
    const widget = instance('scene', { layers, captions });
    expect(treeCss([block([widget])])).toContain('.lpb-scene__caption[data-caption="0"]{left:0;right:auto;top:0');
  });
});

describe('#lpb-only (ADR 24)', () => {
  const heading = instance('heading', { text: 'Title' });
  const blocks = [block([instance('heading', { text: 'Top' })]), block([heading, instance('text', { content: '<p>Body</p>' })]), block([instance('heading', { text: 'Bottom' })])];

  function mount(hash: string) {
    vi.stubGlobal('location', { hash });
    document.body.innerHTML = page(blocks);
    const root = document.querySelector<HTMLElement>('.lpb-page')!;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 321.4, top: 0, bottom: 321.4, left: 0, right: 0, width: 0, x: 0, y: 0, toJSON: () => ({}) });
    const cleanup = enhance(root);
    return { root, cleanup };
  }
  const shown = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>(':scope > .lpb-block')).map((b) => b.style.display !== 'none');

  it('reads the node from the hash, alone or with lpb-still', () => {
    expect(previewOnly('#lpb-only=01JCABC')).toBe('01jcabc');
    expect(previewOnly('#lpb-still=@0.3&lpb-only=01JCABC')).toBe('01jcabc');
    expect(previewOnly('#lpb-only=01JCABC&lpb-still=01JD@0.6')).toBe('01jcabc');
    expect(previewOnly('#lpb-only=')).toBeNull();
    expect(previewOnly('#lpb-only=a;b')).toBeNull();
    expect(previewOnly('')).toBeNull();
  });

  it('hides the other blocks and sets the node height once its images are ready', async () => {
    const { root } = mount(`#lpb-only=${blocks[1].id}`);
    expect(shown(root)).toEqual([false, true, false]);
    expect(root.querySelector<HTMLElement>(':scope > .lpb-block')!.hasAttribute('data-lpb-only-hidden')).toBe(true);
    await vi.waitFor(() => expect(document.documentElement.dataset.lpbReady).toBe('1'));
    expect(document.documentElement.dataset.lpbOnlyHeight).toBe('322');
    expect(document.documentElement.hasAttribute('data-lpb-only-missing')).toBe(false);
  });

  it('with a widget id, shows its whole block and hides fixed elements outside the widget', async () => {
    vi.stubGlobal('location', { hash: '' });
    document.body.innerHTML = page(blocks);
    const sibling = document.querySelectorAll<HTMLElement>('.lpb-page > .lpb-block')[1].querySelector<HTMLElement>('[data-lpb-widget="text"]')!;
    sibling.style.position = 'fixed';
    vi.stubGlobal('location', { hash: `#lpb-only=${heading.id}&lpb-still=@0.5` });
    const root = document.querySelector<HTMLElement>('.lpb-page')!;
    enhance(root);
    expect(shown(root)).toEqual([false, true, false]);
    expect(sibling.style.display).toBe('none');
    expect(root.querySelector<HTMLElement>(`.lpb-n-${heading.id.toLowerCase()}`)!.style.display).toBe('');
    await vi.waitFor(() => expect(document.documentElement.dataset.lpbReady).toBe('1'));
  });

  it('shows nothing for an unknown id and is ready at once', () => {
    const { root } = mount('#lpb-only=01JCNOTHERE');
    expect(shown(root)).toEqual([false, false, false]);
    expect(document.documentElement.hasAttribute('data-lpb-only-missing')).toBe(true);
    expect(document.documentElement.dataset.lpbReady).toBe('1');
  });

  it('shows a scene in the node unpinned at its still frame, or at the lpb-still moment', () => {
    const scene = instance('scene', { static_at: 0.5, layers: [{ media: { $media: 1 }, keyframes: [{ at: 0, x: 0 }, { at: 1, x: 100, easing: 'linear' }] }] });
    const sceneBlocks = [block([scene]), block([instance('heading', { text: 'Other' })])];
    vi.stubGlobal('location', { hash: `#lpb-only=${sceneBlocks[0].id}` });
    document.body.innerHTML = page(sceneBlocks);
    enhance(document.querySelector('.lpb-page'));
    const element = document.querySelector<HTMLElement>('.lpb-scene')!;
    expect(element.dataset.lpbStill).toBe('1');
    expect(element.dataset.lpbMode).toBeUndefined();
    expect(element.querySelector<HTMLElement>('.lpb-scene__layer')!.style.getPropertyValue('--lpb-scene-x')).toBe('50');

    document.documentElement.removeAttribute('data-lpb-ready');
    vi.stubGlobal('location', { hash: `#lpb-only=${sceneBlocks[0].id}&lpb-still=${scene.id}@0.25` });
    document.body.innerHTML = page(sceneBlocks);
    enhance(document.querySelector('.lpb-page'));
    expect(document.querySelector<HTMLElement>('.lpb-scene__layer')!.style.getPropertyValue('--lpb-scene-x')).toBe('25');
  });
});

describe('image loading priority (ADR 27)', () => {
  const image = (id: number, extra: Record<string, unknown> = {}) => instance('image', { image: { $media: id }, ...extra });

  it('loads the header and the first block eagerly, the first image with high priority', () => {
    const blocks = [
      block([instance('nav-menu', { location: 'main' }), image(1)]),
      block([image(2), image(3)]),
      block([image(4)]),
      block([image(5)], { styles: [{ breakpoint: null, state: null, props: { position: 'sticky', top: '0' } }] }),
    ];
    const html = page(blocks);
    const [logo, hero, second, later, pinned] = imgs(html);
    expect(logo).toContain('loading="eager"');
    expect(logo).not.toContain('fetchpriority');
    expect(hero).toContain('loading="eager" fetchpriority="high" decoding="async"');
    expect(second).toContain('loading="eager"');
    expect(second).not.toContain('fetchpriority');
    expect(later).toContain('loading="lazy" decoding="async"');
    expect(pinned).toContain('loading="eager"');
    // Computed from the payload only: the same on every render
    expect(page(blocks)).toBe(html);
  });

  it('follows the priority setting both ways', () => {
    const [low, , high] = imgs(page([block([image(1, { priority: 'low' }), image(2)]), block([image(3, { priority: 'high' })])]));
    expect(low).toContain('loading="lazy"');
    expect(high).toContain('loading="eager" fetchpriority="high"');
    // A low first image leaves the high priority to the next one
    expect(imgs(page([block([image(1, { priority: 'low' }), image(2)])]))[1]).toContain('fetchpriority="high"');
  });

  it('keeps later slides and frames lazy, and scene layers out of the high priority', () => {
    const carousel = instance('image-carousel', { slides: [{ image: { $media: 1 } }, { image: { $media: 2 } }] });
    const scene = instance('scene', { layers: [{ media: { $media: 3 } }] });
    const [first, second, layer] = imgs(page([block([carousel, scene])]));
    expect(first).toContain('loading="eager" fetchpriority="high"');
    expect(second).toContain('loading="lazy"');
    expect(layer).toContain('loading="eager"');
    expect(imgs(page([block([scene])]))[0]).not.toContain('fetchpriority');
    // Further down, scene layers are lazy too
    expect(imgs(page([block([]), block([scene])]))[0]).toContain('loading="lazy"');
  });

  it('writes width and height from the media record', () => {
    expect(imgs(page([block([image(1)])]))[0]).toContain('width="1600" height="900"');
    const bare = renderToString(renderWidget(image(1), { resolveMedia: media }));
    expect(bare).not.toContain('width=');
    expect(bare).toContain('loading="lazy"');
  });
});

describe('srcset and sizes (ADR 27)', () => {
  const srcset = 'https://cdn.example/1-480.webp 480w, https://cdn.example/1-960.webp 960w, https://cdn.example/1.jpg 1600w';
  const attr = (img: string | undefined, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(img ?? '')?.[1];

  it('lists the variants and the original, and sizes a plain image to the viewport', () => {
    const [img] = imgs(page([block([instance('image', { image: { $media: 1 } })])]));
    expect(attr(img, 'srcset')).toBe(srcset);
    expect(attr(img, 'sizes')).toBe('100vw');
  });

  it('sizes a gallery of 3, a carousel of 2, a grid image and a scene layer', () => {
    const gallery = instance('gallery', { columns: 3, images: [{ image: { $media: 1 } }] });
    const carousel = instance('image-carousel', { per_view: 2, slides: [{ image: { $media: 1 } }] });
    const scene = instance('scene', { layers: [{ media: { $media: 1 }, placements: [{ width: '40%' }, { breakpoint: 'mobile', width: '90%' }] }, { media: { $media: 1 }, placements: [{ fit: 'cover' }] }] });
    const grid = block([instance('image', { image: { $media: 1 } })], { type: 'grid', styles: [{ breakpoint: null, state: null, props: { 'grid-template-columns': 'repeat(3, minmax(0, 1fr))' } }] });
    const nested = block([], { type: 'grid', styles: [{ breakpoint: null, state: null, props: { 'grid-template-columns': '1fr 2fr' } }], children: [block([instance('image', { image: { $media: 1 } })])] });
    const sizes = imgs(page([block([gallery, carousel, scene]), grid, nested])).map((img) => attr(img, 'sizes'));
    expect(sizes).toEqual(['(max-width: 767px) 50vw, 33.33vw', '50vw', '40vw', '100vw', '(max-width: 767px) 100vw, 33.33vw', '(max-width: 767px) 100vw, 50vw']);
  });

  it('takes the sizes setting when it is valid', () => {
    const [custom, invalid] = imgs(page([block([
      instance('image', { image: { $media: 1 }, sizes: '(max-width: 600px) 90vw, 400px' }),
      instance('image', { image: { $media: 1 }, sizes: '100vw" onload="x' }),
    ])]));
    expect(attr(custom, 'sizes')).toBe('(max-width: 600px) 90vw, 400px');
    expect(attr(invalid, 'sizes')).toBe('100vw');
  });

  it('writes no srcset without variants, and drops unsafe variants', () => {
    const plain = renderToString(renderPage({ blocks: [block([instance('image', { image: { $media: 1 } })])] }, { resolveMedia: (id) => sized(Number(id), false) }));
    expect(plain).not.toContain('srcset');
    expect(plain).not.toContain('sizes');
    const unsafe: Media = { ...sized(1), meta: { width: 800, variants: [{ width: 400, url: 'javascript:alert(1)' }, { width: 200, url: 'https://cdn.example/a b,c.webp' }, { width: 0, url: 'https://cdn.example/0.webp' }] } };
    const html = renderToString(renderPage({ blocks: [block([instance('image', { image: { $media: 1 } })])] }, { resolveMedia: () => unsafe }));
    expect(attr(imgs(html)[0], 'srcset')).toBe('https://cdn.example/a%20b%2Cc.webp 200w, https://cdn.example/1.jpg 800w');
  });
});

describe('block anchors (ADR 28)', () => {
  it('writes a valid anchor as the block id', () => {
    const html = page([block([], { anchor: 'contato' }), block([], { anchor: '1bad' }), block([], { anchor: 'x"><script>' }), block([])]);
    expect(html).toContain('id="contato" data-lpb-block');
    expect(html.match(/ id="/g)).toHaveLength(1);
  });

  it('writes anchors of nested blocks too', () => {
    expect(page([block([], { children: [block([], { anchor: 'inner_part-2' })] })])).toContain('id="inner_part-2"');
  });
});

describe('widget fixes (ADR 26)', () => {
  const render = (widget: string, config: Record<string, unknown>) => renderToString(renderWidget(instance(widget, config), { resolveMedia: media }));

  it('renders social networks as SVG icons in 44px targets, never letters', () => {
    const networks = ['facebook', 'x', 'instagram', 'linkedin', 'youtube', 'tiktok', 'github', 'whatsapp', 'telegram', 'pinterest', 'reddit', 'email'];
    const html = render('social-icons', { items: [...networks.map((network) => ({ network, url: 'https://example.com/a' })), { network: 'mastodon', url: 'https://example.com/m' }] });
    const links = html.match(/<a [^>]*>.*?<\/a>/g)!;
    expect(links).toHaveLength(13);
    for (const link of links) {
      expect(link).toMatch(/<a [^>]*aria-label="[^"]+"[^>]*><svg class="lpb-icon"[^>]*><path d="[^"]+"><\/path><\/svg><\/a>/);
      expect(link.replace(/<[^>]*>/g, '')).toBe('');
    }
    expect(links[1]).toContain('aria-label="X"');
    expect(links[1]).not.toContain('d="M6 6l12 12M18 6L6 18"');
    // A network without an icon gets the generic link icon
    expect(links[12]).toContain('d="M10 14a4 4 0 005.7 0l3-3');
    expect(links[11]).toContain('href="mailto:https://example.com/a"');
    expect(html).toContain('style="--lpb-social-size:24px"');
    expect(render('social-icons', { size: 40, items: [] })).toContain('--lpb-social-size:40px');
    expect(css).toContain('width: max(44px, calc(var(--lpb-social-size, 24px) * 1.75)); height: max(44px, calc(var(--lpb-social-size, 24px) * 1.75))');
  });

  it('stretches the title link over linked boxes', () => {
    expect(render('icon-box', { icon: 'rocket', title: 'Fast', link: { url: '/fast' }, description: '<p><a href="/more">More</a></p>' }))
      .toContain('class="lpb-icon-box lpb-box lpb-box--top lpb-box--link"');
    expect(render('image-box', { image: { $media: 1 }, title: 'Photo', link: { url: '/photo' } })).toContain('lpb-box--link');
    expect(render('icon-box', { icon: 'rocket', title: 'Fast' })).not.toContain('lpb-box--link');
    expect(render('icon-box', { icon: 'rocket', title: 'Fast', link: { url: 'javascript:x' } })).not.toContain('lpb-box--link');
    expect(css).toContain('.lpb-box--link { position: relative; }');
    expect(css).toContain('.lpb-box--link .lpb-box__title a::after { content: ""; position: absolute; inset: 0; }');
    expect(css).toContain('.lpb-box--link .lpb-box__description a { position: relative; z-index: 1; }');
  });

  it('gives the typing cursor to the active word only', () => {
    const html = render('animated-headline', { before: 'We build', rotating: ['websites', 'apps'], animation: 'typing' });
    expect(html).toContain('<span class="lpb-animated-headline__words" aria-hidden="true"><span class="lpb-animated-headline__word is-active">websites</span><span class="lpb-animated-headline__word">apps</span></span>');
    expect(css).toContain('.lpb-animated-headline--typing .lpb-animated-headline__word { position: absolute; left: 0; top: 0; white-space: nowrap; }');
    expect(css).toContain('.lpb-animated-headline--typing .lpb-animated-headline__word.is-active { position: relative;');
    expect(css).toContain('.lpb-animated-headline--typing .lpb-animated-headline__word.is-active::after { content: "";');
    expect(css).not.toMatch(/__word\.is-active \{[^}]*border-right/);
  });

  it('puts typography defaults on the wrapper with no specificity, and the inner element inherits', () => {
    expect(css).toContain(':where(.lpb-w-heading, .lpb-w-animated-headline, .lpb-w-text-path) { font-family: var(--lpb-font-heading); }');
    expect(css).toContain(':where(.lpb-w-heading, .lpb-w-animated-headline):where(:has(> h2)) { font-size: 1.5em; }');
    expect(css).toContain('.lpb-heading, .lpb-animated-headline { margin: 0; font: inherit; font-size: 1em; }');
    expect(css).toContain('.lpb-box__title, .lpb-cta__title, .lpb-price-table__heading { font: inherit; }');
    // The text path takes the wrapper's size unless font_size is set
    expect(render('text-path', { text: 'Curve' })).not.toContain('font-size');
    expect(render('text-path', { text: 'Curve', font_size: 30 })).toContain('style="font-size:30px"');
  });

  it('colours rich text links like the text around them, and gives the price table a surface', () => {
    expect(css).toContain('.lpb-rich-text a, .lpb-rich-text a:visited, .lpb-rich-text a:hover { color: var(--lpb-link-color, currentColor); text-decoration: underline; text-underline-offset: .15em; }');
    expect(css).toMatch(/\.lpb-price-table \{[^}]*background: var\(--lpb-color-background\); color: var\(--lpb-color-text\);/);
  });

  it('stacks scrollytelling side layouts on phones in every mode, with the card colours as a pair', () => {
    const phone = /@media \(max-width: 767px\) \{\n  \.lpb-scrolly--side\.lpb-scrolly--text-start, \.lpb-scrolly--side\.lpb-scrolly--text-end \{ --lpb-scrolly-cols: minmax\(0, 1fr\);/;
    expect(css).toMatch(phone);
    expect(css).toContain('var(--lpb-scrolly-card-bg, color-mix(in srgb, var(--lpb-color-background, #fff) 88%, transparent))');
    expect(css).toContain('color: var(--lpb-scrolly-card-color, var(--lpb-color-text));');
    expect(css).not.toContain('rgb(255 255 255 / .88)');
  });

  it('emits custom properties of node styles safely', () => {
    const out = variantsCss('01JCNODE', [
      { breakpoint: null, state: null, props: { '--lpb-color-primary': '#e11d48', '--lpb-color-primary-contrast': { $var: 'color-text' }, '--Bad_Name': 'red', '--x;}body{': 'red', '--lpb-link-color': 'red;}</style><script>' } },
      { breakpoint: 'mobile', state: 'hover', props: { '--lpb-color-primary': 'rgb(0 0 0)' } },
    ]);
    expect(out).toBe('.lpb-n-01jcnode{--lpb-color-primary:#e11d48;--lpb-color-primary-contrast:var(--lpb-color-text);--Bad_Name:red;--lpb-link-color:red/stylescript}'
      + '@media (max-width:767px){.lpb-n-01jcnode:hover{--lpb-color-primary:rgb(0 0 0)}}');
  });
});
