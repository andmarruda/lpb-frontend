/**
 * The "scene" behaviour (ADR 15 of the Laravel package): drives the
 * timeline of an animated scene and hands Lottie and model layers to the
 * runtimes registered with registerSceneLayer.
 *
 * - scroll: sets data-lpb-mode="scroll" (the stylesheet pins the stage) and
 *   follows the scroll through the scene, read once per animation frame and
 *   only while the scene is on screen;
 * - enter: plays once over data-duration when half of the scene is visible;
 * - loop: repeats while the scene is visible.
 *
 * With prefers-reduced-motion nothing is enhanced: the rendered still frame
 * and the caption list stay as they are.
 */
import { sceneFrame, sceneLayerState, sceneProgress, type SceneKeyframe } from './widgets/scene.js';

type Cleanup = () => void;

/** Dispatched on a scene to show a moment: detail { progress: number } (0 to 1). Editors and the live mode use it to preview scenes. */
export const SCENE_SEEK_EVENT = 'lpb:scene-seek';

/** Dispatched (bubbling) by a scene when its progress changes, at most once per animation frame: detail { progress: number }. */
export const SCENE_PROGRESS_EVENT = 'lpb:scene-progress';

export interface SceneLayerSource {
  type: string;
  /** URL of the Lottie JSON or glTF binary */
  src: string;
  /** glTF animation clip name (model layers) */
  clip?: string;
}

export interface SceneLayerController {
  /** Shows the layer's own animation at a progress from 0 to 1. */
  seek(progress: number): void;
  /** Releases everything the runtime holds (WebGL context, DOM, listeners). */
  destroy(): void;
}

/**
 * Creates a runtime layer inside `container` (an empty element over the
 * layer's poster, sized like it). Rejects when the runtime or the file
 * cannot be loaded; the poster then stays.
 */
export type SceneLayerFactory = (container: HTMLElement, source: SceneLayerSource) => Promise<SceneLayerController>;

const factories = new Map<string, SceneLayerFactory>();
const warned = new Set<string>();

/**
 * Registers the runtime of a layer type. The optional entry points
 * `@andmarruda/lpb-core/scene-lottie` and `@andmarruda/lpb-core/scene-model`
 * call it for "lottie" and "model".
 */
export function registerSceneLayer(type: string, factory: SceneLayerFactory): void {
  factories.set(type, factory);
}

/** Runtime layers holding scarce resources (WebGL contexts) are released when the scene is far from the viewport. */
const RELEASE_WHEN_FAR = new Set(['model']);

interface Layer {
  element: HTMLElement;
  type: string;
  keyframes: SceneKeyframe[];
  frames: HTMLImageElement[];
  alt: string;
  src?: string;
  clip?: string;
  runtime: HTMLElement | null;
  controller: SceneLayerController | null;
  /** Bumped to discard a load that finishes after a release */
  token: number;
  loading: boolean;
  progress: number;
}

function parseKeyframes(value: string | undefined): SceneKeyframe[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function sceneBehavior(element: HTMLElement): Cleanup {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return () => {};

  const trigger = element.dataset.trigger === 'enter' || element.dataset.trigger === 'loop' ? element.dataset.trigger : 'scroll';
  const duration = Math.max(300, Number(element.dataset.duration) || 4000);
  const staticAt = sceneProgress(element.dataset.staticAt, 1);
  const stage = element.querySelector<HTMLElement>('.lpb-scene__stage') ?? element;
  const layers: Layer[] = Array.from(element.querySelectorAll<HTMLElement>('.lpb-scene__layer')).map((layer) => {
    const frames = Array.from(layer.querySelectorAll<HTMLImageElement>('.lpb-scene__frame'));
    return {
      element: layer,
      type: layer.dataset.type ?? 'image',
      keyframes: parseKeyframes(layer.dataset.keyframes),
      frames,
      alt: frames.find((frame) => frame.classList.contains('is-active'))?.getAttribute('alt') ?? '',
      src: layer.dataset.src,
      clip: layer.dataset.clip,
      runtime: layer.querySelector<HTMLElement>('.lpb-scene__runtime'),
      controller: null,
      token: 0,
      loading: false,
      progress: 0,
    };
  });
  const captions = Array.from(element.querySelectorAll<HTMLElement>('.lpb-scene__caption')).map((caption) => ({
    element: caption, from: sceneProgress(caption.dataset.from, 0), to: sceneProgress(caption.dataset.to, 1),
  }));
  const cleanups: Cleanup[] = [];
  let destroyed = false;

  element.dataset.lpbMode = trigger;

  let current = -1;
  const apply = (value: number, notify = true) => {
    const at = sceneProgress(value);
    if (at === current) return;
    current = at;
    for (const layer of layers) {
      const state = sceneLayerState(layer.keyframes, at);
      const style = layer.element.style;
      style.setProperty('--lpb-scene-x', String(state.x));
      style.setProperty('--lpb-scene-y', String(state.y));
      style.setProperty('--lpb-scene-s', String(state.scale));
      style.setProperty('--lpb-scene-r', String(state.rotate));
      style.setProperty('--lpb-scene-o', String(state.opacity));
      layer.progress = state.progress;
      if (layer.frames.length) {
        const active = sceneFrame(state.progress, layer.frames.length);
        layer.frames.forEach((frame, i) => {
          frame.classList.toggle('is-active', i === active);
          frame.setAttribute('alt', i === active ? layer.alt : '');
        });
      }
      layer.controller?.seek(state.progress);
    }
    for (const caption of captions) caption.element.classList.toggle('is-visible', at >= caption.from && at <= caption.to);
    element.style.setProperty('--lpb-scene-progress', at.toFixed(4));
    if (notify) element.dispatchEvent(new CustomEvent(SCENE_PROGRESS_EVENT, { detail: { progress: at }, bubbles: true }));
  };

  // Runtime layers (Lottie, model)
  const load = (layer: Layer) => {
    if (layer.controller || layer.loading || !layer.src || !layer.runtime) return;
    const factory = factories.get(layer.type);
    if (!factory) {
      if (!warned.has(layer.type)) {
        warned.add(layer.type);
        console.warn(`[lpb] Scene layers of type "${layer.type}" show their poster: import "@andmarruda/lpb-core/scene-${layer.type}" to animate them.`);
      }
      return;
    }
    layer.loading = true;
    const token = ++layer.token;
    factory(layer.runtime, { type: layer.type, src: layer.src, clip: layer.clip }).then((controller) => {
      if (destroyed || token !== layer.token) {
        controller.destroy();
        return;
      }
      layer.loading = false;
      layer.controller = controller;
      controller.seek(layer.progress);
      layer.element.classList.add('is-ready');
    }, (error: unknown) => {
      if (token !== layer.token) return;
      layer.loading = false;
      console.warn(`[lpb] A ${layer.type} scene layer could not be loaded; its poster is shown.`, error);
    });
  };
  const release = (layer: Layer) => {
    layer.token++;
    layer.loading = false;
    layer.controller?.destroy();
    layer.controller = null;
    layer.element.classList.remove('is-ready');
  };
  const near = (isNear: boolean) => {
    for (const layer of layers) {
      if (isNear) {
        load(layer);
        // The next poses are needed soon
        layer.frames.forEach((frame) => { if (frame.getAttribute('loading') === 'lazy') frame.setAttribute('loading', 'eager'); });
      } else if (RELEASE_WHEN_FAR.has(layer.type)) {
        release(layer);
      }
    }
  };

  const hasObserver = typeof IntersectionObserver !== 'undefined';
  if (hasObserver) {
    const nearby = new IntersectionObserver((entries) => near(entries.some((entry) => entry.isIntersecting)), { rootMargin: '100% 0px' });
    nearby.observe(element);
    cleanups.push(() => nearby.disconnect());
  } else {
    near(true);
  }

  // Timeline
  let frame = 0;
  let playing = false;
  let start: number | null = null;
  const stop = () => { playing = false; cancelAnimationFrame(frame); frame = 0; };
  cleanups.push(stop);

  if (trigger === 'scroll') {
    // 0 when the scene's top reaches the top of the viewport, 1 when the pinned stage reaches the scene's bottom
    const range = () => element.getBoundingClientRect().height - (stage.getBoundingClientRect().height || window.innerHeight);
    const progress = () => {
      const top = element.getBoundingClientRect().top;
      const distance = range();
      return distance > 0 ? -top / distance : top <= 0 ? 1 : 0;
    };
    const update = () => { frame = 0; apply(progress()); };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    let listening = false;
    const listen = (on: boolean) => {
      if (on === listening) return;
      listening = on;
      if (on) {
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule);
        schedule();
      } else {
        window.removeEventListener('scroll', schedule);
        window.removeEventListener('resize', schedule);
      }
    };
    cleanups.push(() => listen(false));
    apply(progress(), false);
    if (hasObserver) {
      const visibility = new IntersectionObserver((entries) => listen(entries.some((entry) => entry.isIntersecting)));
      visibility.observe(element);
      cleanups.push(() => visibility.disconnect());
    } else {
      listen(true);
    }
    on(element, SCENE_SEEK_EVENT, (event: CustomEvent<{ progress?: number }>) => {
      const at = sceneProgress(event.detail?.progress);
      window.scrollTo({ top: window.scrollY + element.getBoundingClientRect().top + Math.max(0, range()) * at });
      apply(at);
    }, cleanups);
  } else {
    const tick = (now: number) => {
      if (start === null) start = now;
      const t = (now - start) / duration;
      if (trigger === 'loop') {
        apply(t % 1);
      } else {
        apply(Math.min(1, t));
        if (t >= 1) { stop(); return; }
      }
      frame = requestAnimationFrame(tick);
    };
    const play = () => {
      if (playing) return;
      playing = true;
      start = null;
      frame = requestAnimationFrame(tick);
    };
    let played = false;
    const visible = (isVisible: boolean) => {
      if (trigger === 'loop') {
        if (isVisible) play(); else stop();
      } else if (isVisible && !played) {
        played = true;
        play();
      }
    };
    if (hasObserver) {
      const visibility = new IntersectionObserver((entries) => visible(entries.some((entry) => entry.isIntersecting)), { threshold: 0.5 });
      visibility.observe(element);
      cleanups.push(() => visibility.disconnect());
    } else {
      visible(true);
    }
    on(element, SCENE_SEEK_EVENT, (event: CustomEvent<{ progress?: number }>) => {
      stop();
      played = true;
      apply(sceneProgress(event.detail?.progress));
    }, cleanups);
    apply(0, false);
  }

  return () => {
    destroyed = true;
    cleanups.forEach((cleanup) => cleanup());
    layers.forEach(release);
    current = -1;
    apply(staticAt, false);
    delete element.dataset.lpbMode;
    element.style.removeProperty('--lpb-scene-progress');
  };
}

function on(target: EventTarget, type: string, listener: (event: any) => void, cleanups: Cleanup[]): void {
  target.addEventListener(type, listener);
  cleanups.push(() => target.removeEventListener(type, listener));
}
