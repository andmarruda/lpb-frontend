import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SCENE_PROGRESS_EVENT, SCENE_RELEASE_EVENT, SCENE_SEEK_EVENT, enhance, sceneEase, sceneLoopState, sceneCycle, scenePlaybackFrame,
  sceneCameraState, sceneCameraTransform, sceneStill, isSceneEasing, registerSceneLayer, renderToString, renderWidget, sceneCss,
  sceneFrame, sceneLayerState, treeCss, type Media, type SceneLayerController,
} from '../src/index.js';
import { instance, media, payload } from './helpers.js';

const image = (id: number) => ({ $media: id });

const resolveMedia = (id: string | number): Media => {
  if (id === 'lottie') return { id, url: 'https://cdn.example/a.json', mime_type: 'application/json', meta: {} };
  if (id === 'model') return { id, url: 'https://cdn.example/m.glb', mime_type: 'model/gltf-binary', meta: {} };
  return media(id);
};

const render = (config: Record<string, unknown>) => renderToString(renderWidget(instance('scene', config), { resolveMedia }));

function mount(config: Record<string, unknown>): HTMLElement {
  document.body.innerHTML = `<div class="lpb-page">${render(config)}</div>`;
  return document.querySelector<HTMLElement>('.lpb-scene')!;
}

const layer = (root: HTMLElement, i: number) => root.querySelector<HTMLElement>(`.lpb-scene__layer[data-layer="${i}"]`)!;
const x = (element: HTMLElement) => element.style.getPropertyValue('--lpb-scene-x');

/** IntersectionObserver stub that records observers so tests can trigger them */
function stubObservers() {
  const observers: Array<{ callback: IntersectionObserverCallback; options?: IntersectionObserverInit; targets: Element[] }> = [];
  vi.stubGlobal('IntersectionObserver', class {
    targets: Element[] = [];
    constructor(public callback: IntersectionObserverCallback, public options?: IntersectionObserverInit) { observers.push(this as any); }
    observe(target: Element) { this.targets.push(target); }
    disconnect() { this.targets = []; }
  });
  const fire = (match: (o: { options?: IntersectionObserverInit }) => boolean, isIntersecting: boolean) => {
    const observer = observers.find(match)!;
    observer.callback(observer.targets.map((target) => ({ target, isIntersecting }) as any), observer as any);
  };
  return { observers, fire };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Runtimes registered by a test, removed after it */
const registered: Array<() => void> = [];
const register = (...args: Parameters<typeof registerSceneLayer>) => { registered.push(registerSceneLayer(...args)); };

afterEach(() => {
  registered.splice(0).forEach((unregister) => unregister());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('scene interpolation', () => {
  it('interpolates between keyframes with the second keyframe easing', () => {
    const keyframes = [{ at: 0, x: -60, opacity: 0 }, { at: 0.5, x: 40, opacity: 1, easing: 'linear' }, { at: 1, x: 40, scale: 2 }];
    expect(sceneLayerState(keyframes, 0)).toEqual({ x: -60, y: 0, scale: 1, scale_x: 1, scale_y: 1, rotate: 0, skew_x: 0, opacity: 0, progress: 0 });
    expect(sceneLayerState(keyframes, 0.25)).toMatchObject({ x: -10, opacity: 0.5 });
    // ease-in-out from x 40 / scale 1 to scale 2, half way
    expect(sceneLayerState(keyframes, 0.75)).toMatchObject({ x: 40, scale: 1.5, opacity: 1 });
    expect(sceneLayerState(keyframes, 1)).toMatchObject({ x: 40, scale: 2 });
  });

  it('holds the nearest keyframe outside the keyframes and carries values forward', () => {
    const keyframes = [{ at: 0.6, x: 50, easing: 'step' }, { at: 0.2, x: 10, rotate: 90 }];
    expect(sceneLayerState(keyframes, 0)).toMatchObject({ x: 10, rotate: 90 });
    expect(sceneLayerState(keyframes, 0.59)).toMatchObject({ x: 10, rotate: 90 });
    expect(sceneLayerState(keyframes, 0.6)).toMatchObject({ x: 50, rotate: 90 });
    expect(sceneLayerState(keyframes, 0.9)).toMatchObject({ x: 50, rotate: 90 });
  });

  it('follows the scene progress unless a keyframe sets the layer progress', () => {
    expect(sceneLayerState([], 0.3).progress).toBe(0.3);
    expect(sceneLayerState([{ at: 0, x: 5 }], 0.3).progress).toBe(0.3);
    expect(sceneLayerState([{ at: 0.5, progress: 1 }], 0.1).progress).toBe(1);
    expect(sceneLayerState([{ at: 0, progress: 0 }, { at: 1, progress: 1, easing: 'linear' }], 0.3).progress).toBeCloseTo(0.3);
  });

  it('clamps values and ignores invalid keyframes', () => {
    const state = sceneLayerState([{ at: 'x', x: 10 }, { at: 0, x: 900, opacity: -1, scale: 'big' }, null], 2);
    expect(state).toEqual({ x: 200, y: 0, scale: 1, scale_x: 1, scale_y: 1, rotate: 0, skew_x: 0, opacity: 0, progress: 1 });
  });

  it('eases and picks frames', () => {
    const at = (easing: string, progress: number) => sceneLayerState([{ at: 0, x: 0 }, { at: 1, x: 100, easing }], progress).x;
    expect(at('linear', 0.25)).toBe(25);
    expect(at('ease-in', 0.5)).toBe(25);
    expect(at('ease-out', 0.5)).toBe(75);
    expect(at('ease-in-out', 0.5)).toBe(50);
    expect(at('step', 0.99)).toBe(0);
    expect(at('step', 1)).toBe(100);
    expect(at('bounce', 0.5)).toBe(50); // unknown easings fall back to ease-in-out
    expect(sceneFrame(0, 3)).toBe(0);
    expect(sceneFrame(0.5, 3)).toBe(1);
    expect(sceneFrame(1, 3)).toBe(2);
    expect(sceneFrame(0.7, 1)).toBe(0);
  });
});

describe('scene widget', () => {
  it('renders the still frame, layers and captions', () => {
    const html = render({
      label: 'An ambulance arrives', background_color: '#e0f2fe', scroll_length: '200vh',
      captions: [{ text: '<p>Help is called.</p>', from: 0, to: 0.4, position: 'top' }, { text: '<p>It arrives.</p>', from: 0.5 }],
      layers: [
        { media: image(1), alt: 'Street', z: 0 },
        { media: image(2), z: 3, keyframes: [{ at: 0, x: -60 }, { at: 0.6, x: 40, easing: 'ease-out' }] },
      ],
    });
    expect(html).toContain('<figure class="lpb-scene lpb-scene--scroll" data-lpb="scene" data-trigger="scroll" data-duration="4000" data-static-at="1" style="--lpb-scene-length:200vh;--lpb-scene-bg:#e0f2fe">');
    expect(html).toContain('<div class="lpb-scene__stage" role="img" aria-label="An ambulance arrives">');
    expect(html).toContain('<div class="lpb-scene__layer lpb-scene__layer--image" data-layer="0" data-type="image" style="--lpb-scene-x:0;--lpb-scene-y:0;--lpb-scene-s:1;--lpb-scene-r:0;--lpb-scene-o:1"><img src="https://cdn.example/1.jpg" alt="Street" loading="lazy" decoding="async"></div>');
    // Still frame at static_at = 1: after the last keyframe
    expect(html).toContain('data-keyframes="[{&quot;at&quot;:0,&quot;x&quot;:-60},{&quot;at&quot;:0.6,&quot;x&quot;:40,&quot;easing&quot;:&quot;ease-out&quot;}]" style="--lpb-scene-x:40;--lpb-scene-y:0;--lpb-scene-s:1;--lpb-scene-r:0;--lpb-scene-o:1;z-index:3"');
    expect(html).toContain('<div class="lpb-scene__caption lpb-scene__caption--top" data-caption="0" data-from="0" data-to="0.4" aria-hidden="true">');
    expect(html).toContain('<div class="lpb-scene__caption lpb-scene__caption--bottom is-visible" data-caption="1" data-from="0.5" data-to="1" aria-hidden="true">');
    expect(html).toContain('<figcaption class="lpb-scene__captions"><div class="lpb-scene__text lpb-rich-text"><p>Help is called.</p></div><div class="lpb-scene__text lpb-rich-text"><p>It arrives.</p></div></figcaption>');
  });

  it('renders frames with the still frame active and later frames lazy', () => {
    const html = render({ static_at: 0, layers: [{ type: 'frames', alt: 'A person', frames: [{ image: image(1) }, { image: image(2) }, { image: image(3) }] }] });
    expect(html).toContain('data-frames="3"');
    expect(html).toContain('<img src="https://cdn.example/1.jpg" alt="A person" class="lpb-scene__frame is-active" data-frame="0" loading="lazy" decoding="async">');
    expect(html).toContain('<img src="https://cdn.example/2.jpg" alt="A person" class="lpb-scene__frame" data-frame="1" loading="lazy" decoding="async">');
  });

  it('renders runtime layers as posters, with their file only when its type matches', () => {
    const html = render({
      layers: [
        { type: 'lottie', media: image('lottie' as any), poster: image(5) },
        { type: 'model', media: image('model' as any), poster: image(6), clip: 'Walk' },
        { type: 'model', media: image(7), poster: image(8) },
        { type: 'lottie', media: image('lottie' as any) },
      ],
    });
    expect(html).toContain('data-type="lottie" style="--lpb-scene-x:0;--lpb-scene-y:0;--lpb-scene-s:1;--lpb-scene-r:0;--lpb-scene-o:1" data-src="https://cdn.example/a.json"><img src="https://cdn.example/5.jpg" alt="Image 5" class="lpb-scene__poster" loading="lazy" decoding="async"><div class="lpb-scene__runtime" aria-hidden="true"></div></div>');
    expect(html).toContain('data-src="https://cdn.example/m.glb" data-clip="Walk"');
    // An image given as a model: poster only
    expect(html).toContain('data-layer="2" data-type="model" style="--lpb-scene-x:0;--lpb-scene-y:0;--lpb-scene-s:1;--lpb-scene-r:0;--lpb-scene-o:1"><img src="https://cdn.example/8.jpg"');
    expect(html).not.toContain('7.jpg');
    // Without a poster the runtime still gets its container
    expect(html).toContain('data-layer="3" data-type="lottie"');
  });

  it('refuses unknown options and unsafe values', () => {
    const html = render({
      trigger: 'hover', duration: 1, scroll_length: 'calc(1px)', background_color: 'red;position:fixed', static_at: 7,
      captions: [{ text: '<p onclick="x()">Hi<script>x</script></p>', position: 'nowhere' }],
      layers: [{ type: 'video', media: { id: 1, url: 'javascript:alert(1)', mime_type: 'image/png', meta: {} } }, { media: image(2), z: 999 }],
    });
    expect(html).toContain('lpb-scene--scroll');
    expect(html).toContain('data-duration="300"');
    expect(html).toContain('--lpb-scene-length:150vh');
    expect(html).not.toContain('position:fixed');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('z-index:100');
    expect(html).toContain('lpb-scene__caption--bottom');
    expect(html).toContain('<p>Hi</p>');
    expect(html).not.toContain('onclick');
    expect(render({ layers: [] })).toMatch(/data-lpb-widget="scene"><\/div>$/);
  });
});

describe('scene placement css', () => {
  it('places each layer per breakpoint and is part of the tree css', () => {
    const config = { layers: [{ placements: [{ breakpoint: 'mobile', width: '40%' }, { anchor: 'bottom-left', offset_x: '20%', width: '18%' }] }, {}] };
    expect(sceneCss('.x', config, { desktop: null, mobile: 767 })).toBe(
      '.x .lpb-scene__layer[data-layer="0"]{--lpb-scene-ax:0%;--lpb-scene-ay:100%;--lpb-scene-ox:20%;--lpb-scene-oy:0px;--lpb-scene-w:18%;--lpb-scene-h:auto;--lpb-scene-fit:contain;--lpb-scene-pos:0% 100%}'
      + '@media (max-width:767px){.x .lpb-scene__layer[data-layer="0"]{--lpb-scene-ax:50%;--lpb-scene-ay:50%;--lpb-scene-ox:0px;--lpb-scene-oy:0px;--lpb-scene-w:40%;--lpb-scene-h:auto;--lpb-scene-fit:contain;--lpb-scene-pos:50% 50%}}',
    );
    const widget = instance('scene', config);
    expect(treeCss(payload([{ id: 'B1', type: 'flex', styles: [], widgets: [widget], children: [] }]).blocks))
      .toContain(`.lpb-n-${widget.id.toLowerCase()} .lpb-scene__layer[data-layer="0"]{--lpb-scene-ax:0%`);
  });
});

describe('scene behaviour', () => {
  const ambulance = { layers: [{ media: image(1), keyframes: [{ at: 0, x: -60 }, { at: 1, x: 40, easing: 'linear' }] }] };

  it('follows the scroll while pinned and seeks on request', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { fn(0); return 0; });
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    const root = mount({ ...ambulance, captions: [{ text: '<p>A</p>', from: 0, to: 0.4 }] });
    let top = 0;
    root.getBoundingClientRect = () => ({ top, height: 2500, bottom: top + 2500, left: 0, right: 0, width: 0, x: 0, y: top, toJSON() {} });
    root.querySelector<HTMLElement>('.lpb-scene__stage')!.getBoundingClientRect = () => ({ top: 0, height: 1000 } as DOMRect);
    const progress: number[] = [];
    root.addEventListener(SCENE_PROGRESS_EVENT, (e) => progress.push((e as CustomEvent).detail.progress));

    const cleanup = enhance(root.parentElement);
    expect(root.dataset.lpbMode).toBe('scroll');
    expect(x(layer(root, 0))).toBe('-60');
    expect(root.querySelector('.lpb-scene__caption')!.classList.contains('is-visible')).toBe(true);

    top = -750; // half of the 1500px pinned range
    window.dispatchEvent(new Event('scroll'));
    expect(x(layer(root, 0))).toBe('-10');
    expect(root.style.getPropertyValue('--lpb-scene-progress')).toBe('0.5000');
    expect(root.querySelector('.lpb-scene__caption')!.classList.contains('is-visible')).toBe(false);
    expect(progress).toEqual([0.5]);

    top = 0;
    root.dispatchEvent(new CustomEvent(SCENE_SEEK_EVENT, { detail: { progress: 1 } }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 1500 });
    expect(x(layer(root, 0))).toBe('40');

    cleanup();
    expect(root.dataset.lpbMode).toBeUndefined();
    expect(root.style.getPropertyValue('--lpb-scene-progress')).toBe('');
    expect(x(layer(root, 0))).toBe('40');
  });

  it('plays once when half visible (enter) and swaps frames', () => {
    const { fire } = stubObservers();
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const root = mount({
      trigger: 'enter', duration: 1000, static_at: 0,
      layers: [{ type: 'frames', alt: 'Person', frames: [{ image: image(1) }, { image: image(2) }], keyframes: [{ at: 0, progress: 0 }, { at: 0.5, progress: 1, easing: 'step' }] }],
    });
    enhance(root.parentElement);
    expect(root.dataset.lpbMode).toBe('enter');
    const active = () => root.querySelector('.lpb-scene__frame.is-active')!.getAttribute('data-frame');
    expect(active()).toBe('0');

    // Coming near the viewport loads the later frames
    fire((o) => o.options?.rootMargin === '100% 0px', true);
    expect(root.querySelector('[data-frame="1"]')!.getAttribute('loading')).toBe('eager');

    fire((o) => o.options?.threshold === 0.5, true);
    frames.shift()!(100);
    frames.shift()!(600); // 0.5 of 1000ms
    expect(active()).toBe('1');
    frames.shift()!(1200);
    expect(frames).toHaveLength(0);

    // Once only
    fire((o) => o.options?.threshold === 0.5, false);
    fire((o) => o.options?.threshold === 0.5, true);
    expect(frames).toHaveLength(0);
  });

  it('loops while visible and stops when hidden', () => {
    const { fire } = stubObservers();
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
    const cancel = vi.fn();
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const root = mount({ ...ambulance, trigger: 'loop', duration: 1000 });
    enhance(root.parentElement);

    fire((o) => o.options?.threshold === 0.5, true);
    frames.shift()!(0);
    frames.shift()!(1250);
    expect(x(layer(root, 0))).toBe('-35');
    expect(frames).toHaveLength(1);
    fire((o) => o.options?.threshold === 0.5, false);
    expect(cancel).toHaveBeenCalled();
  });

  it('hands runtime layers to registered factories near the viewport and releases models far away', async () => {
    const { fire } = stubObservers();
    const seeks: number[] = [];
    const destroy = vi.fn();
    const factory = vi.fn(async (container: HTMLElement): Promise<SceneLayerController> => {
      container.innerHTML = '<canvas></canvas>';
      return { seek: (p) => seeks.push(p), destroy };
    });
    register('model', factory);
    const root = mount({ trigger: 'enter', layers: [{ type: 'model', media: image('model' as any), poster: image(5), clip: 'Walk', keyframes: [{ at: 0, progress: 0.25 }] }] });
    enhance(root.parentElement);
    expect(factory).not.toHaveBeenCalled();

    fire((o) => o.options?.rootMargin === '100% 0px', true);
    expect(factory).toHaveBeenCalledWith(root.querySelector('.lpb-scene__runtime'), { type: 'model', src: 'https://cdn.example/m.glb', clip: 'Walk' });
    await flush();
    expect(layer(root, 0).classList.contains('is-ready')).toBe(true);
    expect(seeks).toEqual([0.25]);

    fire((o) => o.options?.rootMargin === '100% 0px', false);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(layer(root, 0).classList.contains('is-ready')).toBe(false);
  });

  it('keeps the poster and warns once when no runtime is registered for the type', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const root = mount({ trigger: 'enter', layers: [{ type: 'lottie', media: image('lottie' as any), poster: image(5) }, { type: 'lottie', media: image('lottie' as any), poster: image(6) }] });
    enhance(root.parentElement);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('@andmarruda/lpb-core/scene-lottie');
    expect(layer(root, 0).classList.contains('is-ready')).toBe(false);
  });

  it('discards a runtime that finishes loading after cleanup', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const destroy = vi.fn();
    register('lottie', async () => ({ seek() {}, destroy }));
    const root = mount({ trigger: 'enter', layers: [{ type: 'lottie', media: image('lottie' as any), poster: image(5) }] });
    const cleanup = enhance(root.parentElement);
    cleanup();
    await flush();
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(layer(root, 0).classList.contains('is-ready')).toBe(false);
  });

  it('does nothing with reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    const root = mount(ambulance);
    enhance(root.parentElement);
    expect(root.dataset.lpbMode).toBeUndefined();
    expect(x(layer(root, 0))).toBe('40');
  });
});

describe('scene motion v2 (ADR 17)', () => {
  it('understands presets and cubic-bezier easings', () => {
    expect(isSceneEasing('back-out')).toBe(true);
    expect(isSceneEasing('cubic-bezier(.34, 1.56, .64, 1)')).toBe(true);
    expect(isSceneEasing('cubic-bezier(1.2, 0, 0, 1)')).toBe(false); // x out of 0..1
    expect(isSceneEasing('bounce')).toBe(false);
    for (const easing of ['back-in', 'back-out', 'back-in-out', 'bounce-out', 'elastic-out', 'spring', 'cubic-bezier(0,0,1,1)']) {
      expect(sceneEase(easing, 0)).toBe(0);
      expect(sceneEase(easing, 1)).toBe(1);
    }
    expect(sceneEase('cubic-bezier(0,0,1,1)', 0.3)).toBeCloseTo(0.3, 4);
    // Overshoot goes past the end, anticipation goes below the start
    expect(Math.max(...[0.5, 0.6, 0.7, 0.8].map((t) => sceneEase('back-out', t)))).toBeGreaterThan(1);
    expect(Math.min(...[0.1, 0.2, 0.3].map((t) => sceneEase('back-in', t)))).toBeLessThan(0);
    expect(sceneEase('bounce-out', 0.5)).toBeCloseTo(0.765625, 5);
  });

  it('animates axis scales and skew, and emits their variables only when set', () => {
    const state = sceneLayerState([{ at: 0 }, { at: 1, scale_y: 0.5, skew_x: 10, easing: 'linear' }], 0.5);
    expect(state).toMatchObject({ scale_x: 1, scale_y: 0.75, skew_x: 5 });
    const root = mount({ static_at: 0.5, layers: [{ media: image(1), origin: { x: 10, y: 90 }, keyframes: [{ at: 0 }, { at: 1, scale_y: 0.5, easing: 'linear' }] }, { media: image(2) }] });
    expect(layer(root, 0).style.getPropertyValue('--lpb-scene-sy')).toBe('0.75');
    expect(layer(root, 0).style.getPropertyValue('--lpb-scene-origin')).toBe('10% 90%');
    expect(layer(root, 1).getAttribute('style')).not.toContain('--lpb-scene-sx');
    expect(layer(root, 1).getAttribute('style')).not.toContain('origin');
  });

  it('adds loop tracks in time: translation adds, scale and opacity multiply', () => {
    const loops = [{ duration: 1000, mode: 'loop' as const, delay: 0, active_from: 0, active_to: 0.5, keyframes: [{ at: 0, y: 0, scale: 1 }, { at: 1, y: 10, scale: 2, easing: 'linear' as const }] }];
    const base = sceneLayerState([{ at: 0, y: 5, scale: 2 }], 0.2);
    expect(sceneLoopState(base, loops, 0.2)).toMatchObject({ y: 5, scale: 2 }); // still frame: frame 0
    expect(sceneLoopState(base, loops, 0.2, 1250)).toMatchObject({ y: 7.5, scale: 2.5 });
    expect(sceneLoopState(base, loops, 0.8, 1250)).toMatchObject({ y: 5, scale: 2 }); // outside active
    expect(sceneCycle(1500, 1000, 'pingpong')).toBe(0.5);
    expect(sceneCycle(1750, 1000, 'pingpong')).toBe(0.25);
    expect(scenePlaybackFrame(0, 10, 4, 'loop')).toBe(0);
    expect(scenePlaybackFrame(450, 10, 4, 'loop')).toBe(0); // step 4 of 4 frames
    expect(scenePlaybackFrame(500, 10, 4, 'pingpong')).toBe(1); // 0 1 2 3 2 1 | 0 1
  });

  it('moves layers with the camera by depth', () => {
    const camera = sceneCameraState([{ at: 0, x: 0, zoom: 1 }, { at: 1, x: 10, zoom: 2, easing: 'linear' }], 0.5);
    expect(camera).toEqual({ x: 5, y: 0, zoom: 1.5 });
    expect(sceneCameraTransform(camera, 0)).toBe('scale(1.5) translate(-5cqw, 0cqh)');
    expect(sceneCameraTransform(camera, 1)).toBeUndefined(); // far background stays
    expect(sceneCameraTransform(camera, -1)).toBe('scale(2) translate(-10cqw, 0cqh)');
    const root = mount({ static_at: 0.5, camera: [{ at: 0 }, { at: 1, zoom: 2, easing: 'linear' }], layers: [{ media: image(1), z: 3, depth: 0.5 }] });
    const cam = root.querySelector<HTMLElement>('.lpb-scene__cam')!;
    expect(cam.style.transform).toBe('scale(1.25) translate(0cqw, 0cqh)');
    expect(cam.style.zIndex).toBe('3');
    expect(cam.dataset.depth).toBe('0.5');
  });

  it('renders a fixed aspect with bands', () => {
    const root = mount({ aspect: '16:10', aspect_fill: '#111111', background_color: '#ffffff', layers: [{ media: image(1) }] });
    expect(root.classList.contains('lpb-scene--aspect')).toBe(true);
    expect(root.style.getPropertyValue('--lpb-scene-ratio')).toBe('16 / 10');
    expect(root.querySelector('.lpb-scene__box .lpb-scene__layer')).not.toBeNull();
    expect(mount({ aspect: '99:1', layers: [{ media: image(1) }] }).querySelector('.lpb-scene__box')).toBeNull();
  });

  it('runs loops and frame playback while the scene is on screen', () => {
    const { observers } = stubObservers();
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const root = mount({
      trigger: 'enter', static_at: 0,
      layers: [
        { media: image(1), loops: [{ duration: 1000, keyframes: [{ at: 0, x: 0 }, { at: 1, x: 10, easing: 'linear' }] }] },
        { type: 'frames', playback: 'loop', fps: 10, frames: [{ image: image(2) }, { image: image(3) }] },
      ],
    });
    enhance(root.parentElement);
    const onScreen = observers.find((o) => o.options === undefined)!;
    onScreen.callback([{ target: root, isIntersecting: true } as any], onScreen as any);
    frames.shift()!(1000);
    frames.shift()!(1500);
    expect(x(layer(root, 0))).toBe('5');
    expect(root.querySelector('.lpb-scene__frame.is-active')!.getAttribute('data-frame')).toBe('1');
  });
});

describe('scene hold and stills (ADR 20)', () => {
  it('holds a scroll scene without scrolling until released', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { fn(0); return 0; });
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    const root = mount({ layers: [{ media: image(1), keyframes: [{ at: 0, x: -60 }, { at: 1, x: 40, easing: 'linear' }] }] });
    let top = 0;
    root.getBoundingClientRect = () => ({ top, height: 2500 } as DOMRect);
    root.querySelector<HTMLElement>('.lpb-scene__stage')!.getBoundingClientRect = () => ({ top: 0, height: 1000 } as DOMRect);
    enhance(root.parentElement);

    root.dispatchEvent(new CustomEvent(SCENE_SEEK_EVENT, { detail: { progress: 0.5, hold: true } }));
    expect(scrollTo).not.toHaveBeenCalled();
    expect(x(layer(root, 0))).toBe('-10');
    top = -1500;
    window.dispatchEvent(new Event('scroll'));
    expect(x(layer(root, 0))).toBe('-10'); // the scroll is ignored while held
    root.dispatchEvent(new CustomEvent(SCENE_RELEASE_EVENT));
    expect(x(layer(root, 0))).toBe('40');
    expect(root.dataset.lpbHeld).toBeUndefined();
  });

  it('reads stills from the URL hash and shows that moment without pinning', () => {
    expect(sceneStill('#lpb-still=01JCABC@0.3')).toEqual({ node: '01jcabc', progress: 0.3 });
    expect(sceneStill('#lpb-still=@1')).toEqual({ node: null, progress: 1 });
    expect(sceneStill('#other')).toBeNull();

    vi.stubGlobal('location', { hash: '#lpb-still=@0.5' });
    const root = mount({ layers: [{ media: image(1), keyframes: [{ at: 0, x: -60 }, { at: 1, x: 40, easing: 'linear' }] }] });
    enhance(root.parentElement);
    expect(root.dataset.lpbMode).toBeUndefined();
    expect(root.dataset.lpbStill).toBe('1');
    expect(x(layer(root, 0))).toBe('-10');
  });

  it('keeps a hold when the behaviour starts again on the same element, and a held loop does not play', () => {
    const { observers } = stubObservers();
    const fire = (isIntersecting: boolean) => {
      const observer = observers.filter((o) => o.options?.threshold === 0.5).at(-1)!;
      observer.callback([{ target: observer.targets[0], isIntersecting } as any], observer as any);
    };
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const root = mount({ trigger: 'loop', duration: 1000, layers: [{ media: image(1), keyframes: [{ at: 0, x: -60 }, { at: 1, x: 40, easing: 'linear' }] }] });
    let cleanup = enhance(root.parentElement);
    root.dispatchEvent(new CustomEvent(SCENE_SEEK_EVENT, { detail: { progress: 0.5, hold: true } }));
    cleanup();
    cleanup = enhance(root.parentElement);
    expect(x(layer(root, 0))).toBe('-10');
    fire(true);
    expect(frames).toHaveLength(0); // held: no play
    root.dispatchEvent(new CustomEvent(SCENE_RELEASE_EVENT));
    expect(frames.length).toBeGreaterThan(0); // shown and released: plays
    cleanup();
  });

  it('measures scroll progress against the scrolling element it is pinned in', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { fn(0); return 0; });
    document.body.innerHTML = `<div class="scroller" style="overflow-y:auto"><div class="lpb-page">${render({ layers: [{ media: image(1), keyframes: [{ at: 0, x: -60 }, { at: 1, x: 40, easing: 'linear' }] }] })}</div></div>`;
    const scroller = document.querySelector<HTMLElement>('.scroller')!;
    const root = document.querySelector<HTMLElement>('.lpb-scene')!;
    scroller.getBoundingClientRect = () => ({ top: 200 } as DOMRect);
    let top = 200;
    root.getBoundingClientRect = () => ({ top, height: 2500 } as DOMRect);
    root.querySelector<HTMLElement>('.lpb-scene__stage')!.getBoundingClientRect = () => ({ top: 200, height: 1000 } as DOMRect);
    enhance(document.body);
    expect(x(layer(root, 0))).toBe('-60');
    top = 200 - 750; // half the pinned range inside the scroller
    scroller.dispatchEvent(new Event('scroll'));
    expect(x(layer(root, 0))).toBe('-10');
  });
});
