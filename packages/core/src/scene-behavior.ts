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
import { on, onScrollWhileVisible, type Cleanup } from './dom.js';
import {
  sceneCameraState, sceneCameraTransform, sceneCaptionVisible, sceneFrame, sceneLayerState, sceneLayerVars, sceneLoops,
  sceneLoopState, scenePlaybackFrame, sceneProgress, type SceneKeyframe, type SceneLoop,
} from './widgets/scene.js';

/**
 * Dispatched on a scene to show a moment: detail { progress: number, hold?: boolean } (progress 0 to 1).
 * Editors and the live mode use it to preview scenes. Without `hold`, a scroll-driven scene scrolls the
 * window to that moment. With `hold`, it shows the moment without scrolling and ignores the scroll until
 * SCENE_RELEASE_EVENT (ADR 20).
 */
export const SCENE_SEEK_EVENT = 'lpb:scene-seek';

/** Dispatched on a scene held by SCENE_SEEK_EVENT with `hold`: it follows its trigger again. */
export const SCENE_RELEASE_EVENT = 'lpb:scene-release';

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
 * Registers the runtime of a layer type and returns a function that removes
 * it. The optional entry points `@andmarruda/lpb-core/scene-lottie` and
 * `@andmarruda/lpb-core/scene-model` call it for "lottie" and "model".
 */
export function registerSceneLayer(type: string, factory: SceneLayerFactory): Cleanup {
  factories.set(type, factory);
  return () => { if (factories.get(type) === factory) factories.delete(type); };
}

interface Layer {
  element: HTMLElement;
  /** Camera wrapper, when the scene has a camera */
  cam: HTMLElement | null;
  depth: number;
  type: string;
  keyframes: SceneKeyframe[];
  loops: SceneLoop[];
  /** Frames played at their own speed (loop, pingpong), not by progress */
  playback: 'loop' | 'pingpong' | null;
  fps: number;
  frames: HTMLImageElement[];
  src?: string;
  clip?: string;
  runtime: HTMLElement | null;
  controller: SceneLayerController | null;
  /** Bumped to discard a load that finishes after a release */
  token: number;
  loading: boolean;
  progress: number;
}

function parseList(value: string | undefined): any[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * A still requested by the page URL (ADR 20): `#lpb-still=<node id>@<progress>`, or `#lpb-still=@<progress>`
 * for every scene. Screenshot tools use it to look at a scene at one moment.
 */
export function sceneStill(hash = typeof location !== 'undefined' ? location.hash : ''): { node: string | null; progress: number } | null {
  const match = /(?:^#|&)lpb-still=([a-z0-9]*)@([0-9.]+)/i.exec(hash ?? '');
  if (!match) return null;
  return { node: match[1] ? match[1].toLowerCase() : null, progress: sceneProgress(match[2]) };
}

/**
 * The node requested alone by the page URL (ADR 24): `#lpb-only=<node id>`.
 * It combines with lpb-still: `#lpb-only=01JC…&lpb-still=01JD…@0.6`.
 */
export function previewOnly(hash = typeof location !== 'undefined' ? location.hash : ''): string | null {
  const match = /(?:^#|&)lpb-only=([a-z0-9]+)(?:&|$)/i.exec(hash ?? '');
  return match ? match[1].toLowerCase() : null;
}

/** The nearest ancestor that scrolls its content, or null for the window. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const overflow = getComputedStyle(parent).overflowY;
    if (overflow === 'auto' || overflow === 'scroll') return parent;
  }
  return null;
}

/** Shows a scene at one moment, without pinning, loops or triggers. */
function stillScene(element: HTMLElement, progress: number, apply: (at: number) => void): Cleanup {
  element.dataset.lpbStill = '1';
  apply(progress);
  return () => { delete element.dataset.lpbStill; };
}

export function sceneBehavior(element: HTMLElement): Cleanup {
  const staticAt = sceneProgress(element.dataset.staticAt, 1);
  const requested = sceneStill();
  const only = previewOnly();
  // A scene shown alone (ADR 24) is a still too: at the requested moment, or at its still frame, unpinned
  const still = requested && (requested.node === null || element.closest(`.lpb-n-${requested.node}`) !== null)
    ? requested : only && element.closest(`.lpb-n-${only}`) !== null ? { node: only, progress: staticAt } : null;
  const stillHere = still !== null;
  if (!stillHere && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return () => {};

  const trigger = element.dataset.trigger === 'enter' || element.dataset.trigger === 'loop' ? element.dataset.trigger : 'scroll';
  const duration = Math.max(300, Number(element.dataset.duration) || 4000);
  const stage = element.querySelector<HTMLElement>('.lpb-scene__stage') ?? element;
  const camera = parseList(element.dataset.camera);
  const bounds = element.dataset.cameraBounds === 'free' ? 'free' : 'stage';
  const layers: Layer[] = Array.from(element.querySelectorAll<HTMLElement>('.lpb-scene__layer')).map((layer) => {
    const frames = Array.from(layer.querySelectorAll<HTMLImageElement>('.lpb-scene__frame'));
    const cam = layer.parentElement?.classList.contains('lpb-scene__cam') ? layer.parentElement : null;
    const playback = layer.dataset.playback === 'loop' || layer.dataset.playback === 'pingpong' ? layer.dataset.playback : null;
    return {
      element: layer,
      cam,
      depth: Number(cam?.dataset.depth) || 0,
      type: layer.dataset.type ?? 'image',
      keyframes: parseList(layer.dataset.keyframes),
      loops: sceneLoops(parseList(layer.dataset.loops)),
      playback: frames.length > 1 ? playback : null,
      fps: Number(layer.dataset.fps) || 12,
      frames,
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

  let current = -1;
  /** ms since loops and frame playback started; undefined while they rest (still frame, reduced motion) */
  let time: number | undefined;
  const timed = layers.some((layer) => layer.loops.length > 0 || layer.playback !== null);
  const apply = (value: number, notify = true) => {
    const at = sceneProgress(value);
    if (at === current && time === undefined) return;
    const moved = at !== current;
    current = at;
    const view = camera.length ? sceneCameraState(camera, at, bounds) : null;
    for (const layer of layers) {
      const state = sceneLoopState(sceneLayerState(layer.keyframes, at), layer.loops, at, time);
      const vars = sceneLayerVars(state);
      for (const [name, value] of vars) layer.element.style.setProperty(name, value);
      for (const name of ['--lpb-scene-sx', '--lpb-scene-sy', '--lpb-scene-k']) {
        if (!vars.some(([set]) => set === name)) layer.element.style.removeProperty(name);
      }
      if (layer.cam && view) layer.cam.style.transform = sceneCameraTransform(view, layer.depth) ?? '';
      layer.progress = state.progress;
      if (layer.frames.length) {
        const active = layer.playback ? scenePlaybackFrame(time ?? 0, layer.fps, layer.frames.length, layer.playback) : sceneFrame(state.progress, layer.frames.length);
        layer.frames.forEach((frame, i) => frame.classList.toggle('is-active', i === active));
      }
      layer.controller?.seek(state.progress);
    }
    if (!moved) return;
    for (const caption of captions) caption.element.classList.toggle('is-visible', sceneCaptionVisible(caption.from, caption.to, at));
    element.style.setProperty('--lpb-scene-progress', at.toFixed(4));
    if (notify) element.dispatchEvent(new CustomEvent(SCENE_PROGRESS_EVENT, { detail: { progress: at }, bubbles: true }));
  };

  if (stillHere) {
    // A screenshot of one moment: no pinning, triggers or loops
    const done = stillScene(element, still.progress, (at) => apply(at, false));
    return () => {
      done();
      current = -1;
      apply(staticAt, false);
    };
  }

  element.dataset.lpbMode = trigger;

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
      } else if (layer.type === 'model') {
        // Browsers limit live WebGL contexts: a model far from the viewport gives its context back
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

  // Loops and frame playback run in time while the scene is on screen (ADR 17)
  let clock = 0;
  let clockStart: number | null = null;
  const tickClock = (now: number) => {
    if (clockStart === null) clockStart = now - (time ?? 0);
    time = now - clockStart;
    apply(current < 0 ? 0 : current, false);
    clock = requestAnimationFrame(tickClock);
  };
  const runClock = (run: boolean) => {
    if (!timed) return;
    if (run && !clock) {
      clockStart = null;
      clock = requestAnimationFrame(tickClock);
    } else if (!run && clock) {
      cancelAnimationFrame(clock);
      clock = 0;
    }
  };
  cleanups.push(() => runClock(false));
  if (timed) {
    if (hasObserver) {
      const onScreen = new IntersectionObserver((entries) => runClock(entries.some((entry) => entry.isIntersecting)));
      onScreen.observe(element);
      cleanups.push(() => onScreen.disconnect());
    } else {
      runClock(true);
    }
  }

  // A hold outlives re-renders: a behaviour started again on the same element keeps it (ADR 20)
  let held = element.dataset.lpbHeld !== undefined;
  const hold = (at: number) => {
    held = true;
    element.dataset.lpbHeld = String(at);
  };
  const unhold = () => {
    held = false;
    delete element.dataset.lpbHeld;
  };

  if (trigger === 'scroll') {
    // The stage pins to the nearest scrolling element: the window, or a framed live player's viewport
    const scroller = scrollerOf(element);
    // 0 when the scene's top reaches the top of the scroller, 1 when the pinned stage reaches the scene's bottom
    const range = () => element.getBoundingClientRect().height - (stage.getBoundingClientRect().height || window.innerHeight);
    const progress = () => {
      const top = element.getBoundingClientRect().top - (scroller ? scroller.getBoundingClientRect().top : 0);
      const distance = range();
      return distance > 0 ? -top / distance : top <= 0 ? 1 : 0;
    };
    const update = () => { frame = 0; if (!held) apply(progress()); };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    apply(held ? sceneProgress(element.dataset.lpbHeld, staticAt) : progress(), false);
    onScrollWhileVisible(element, schedule, cleanups);
    on(element, SCENE_SEEK_EVENT, (event: CustomEvent<{ progress?: number; hold?: boolean }>) => {
      const at = sceneProgress(event.detail?.progress);
      if (event.detail?.hold) {
        hold(at);
      } else if (!held) {
        const box = element.getBoundingClientRect();
        // Screen pixels to the scroller's own pixels (a framed player is scaled)
        const scale = element.offsetHeight ? box.height / element.offsetHeight : 1;
        const delta = (box.top - (scroller ? scroller.getBoundingClientRect().top : 0) + Math.max(0, range()) * at) / scale;
        if (scroller) scroller.scrollTo({ top: scroller.scrollTop + delta });
        else window.scrollTo({ top: window.scrollY + delta });
      }
      apply(at);
    }, cleanups);
    on(element, SCENE_RELEASE_EVENT, () => {
      unhold();
      apply(progress());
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
    let played = held;
    let shown = false;
    const visible = (isVisible: boolean) => {
      shown = isVisible;
      if (held) return;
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
    on(element, SCENE_SEEK_EVENT, (event: CustomEvent<{ progress?: number; hold?: boolean }>) => {
      stop();
      played = true;
      const at = sceneProgress(event.detail?.progress);
      if (event.detail?.hold) hold(at);
      apply(at);
    }, cleanups);
    on(element, SCENE_RELEASE_EVENT, () => {
      unhold();
      // A looping scene plays on while shown; a scene played once stays where the seek left it
      if (trigger === 'loop' && (shown || !hasObserver)) play();
    }, cleanups);
    apply(held ? sceneProgress(element.dataset.lpbHeld, staticAt) : 0, false);
  }

  return () => {
    destroyed = true;
    cleanups.forEach((cleanup) => cleanup());
    layers.forEach(release);
    current = -1;
    time = undefined;
    apply(staticAt, false);
    delete element.dataset.lpbMode;
    element.style.removeProperty('--lpb-scene-progress');
  };
}
