/**
 * Animated scene (ADR 15 of the Laravel package): layers that move together
 * on one timeline from 0 to 1.
 *
 * The markup shows the scene at its still frame (static_at), computed by the
 * same function the "scene" behaviour uses while animating, so pages without
 * JavaScript, or with reduced motion, get a meaningful picture. Captions are
 * rendered twice: as overlays shown over the animation (aria-hidden) and as
 * a list in reading order (visible without animation, visually hidden with
 * it).
 *
 * Each layer reads its motion from custom properties (--lpb-scene-x, -y, -s,
 * -r, -o) and its placement from treeCss (sceneCss). The stage height is
 * --lpb-scene-height, set in the widget's styles (default 100vh). Lottie and model layers
 * render their poster; the behaviour hands them to runtimes registered with
 * registerSceneLayer.
 */
import type { Breakpoints, Media } from '../types.js';
import { cx, h, type AttrValue, type VNode } from '../vnode.js';
import { mediaAlt, type WidgetRenderer } from './context.js';
import { ANCHORS, length, placementCss, placementRules, type PlacementRule } from './placement.js';
import { colorValue, isImage, pick } from './shared.js';

/** A named curve or `cubic-bezier(x1, y1, x2, y2)` (ADR 17). */
export type SceneEasing =
  | 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'step'
  | 'back-in' | 'back-out' | 'back-in-out' | 'bounce-out' | 'elastic-out' | 'spring'
  | `cubic-bezier(${string})`;

export interface SceneKeyframe {
  at: number;
  x?: number;
  y?: number;
  scale?: number;
  scale_x?: number;
  scale_y?: number;
  rotate?: number;
  skew_x?: number;
  opacity?: number;
  progress?: number;
  easing?: SceneEasing;
}

export interface SceneLayerState {
  /** Translation in percent of the scene's width */
  x: number;
  /** Translation in percent of the scene's height */
  y: number;
  /** Uniform scale, multiplied by scale_x and scale_y */
  scale: number;
  scale_x: number;
  scale_y: number;
  /** Degrees */
  rotate: number;
  /** Degrees */
  skew_x: number;
  opacity: number;
  /** Position inside the layer's own animation (frames, Lottie, model), 0 to 1 */
  progress: number;
}

/** A track that repeats in time, independent of the scene progress (ADR 17). */
export interface SceneLoop {
  duration: number;
  mode: 'loop' | 'pingpong';
  delay: number;
  active_from: number;
  active_to: number;
  keyframes: SceneKeyframe[];
}

export interface SceneCameraState {
  /** Camera position in percent of the stage */
  x: number;
  y: number;
  zoom: number;
}

type Animated = keyof SceneLayerState;

const PROPS: Animated[] = ['x', 'y', 'scale', 'scale_x', 'scale_y', 'rotate', 'skew_x', 'opacity', 'progress'];
const DEFAULTS: SceneLayerState = { x: 0, y: 0, scale: 1, scale_x: 1, scale_y: 1, rotate: 0, skew_x: 0, opacity: 1, progress: 0 };
const BOUNDS: Record<Animated, [number, number]> = {
  x: [-200, 200], y: [-200, 200], scale: [0, 10], scale_x: [0, 10], scale_y: [0, 10], rotate: [-3600, 3600], skew_x: [-80, 80], opacity: [0, 1], progress: [0, 1],
};
/** Loop values add (translation, angles) or multiply (scales, opacity) */
const ADDED: Animated[] = ['x', 'y', 'rotate', 'skew_x'];
const MULTIPLIED: Animated[] = ['scale', 'scale_x', 'scale_y', 'opacity'];
const CAMERA_DEFAULTS = { x: 0, y: 0, zoom: 1 };
const PRESETS = ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'step', 'back-in', 'back-out', 'back-in-out', 'bounce-out', 'elastic-out', 'spring'] as const;
const BEZIER = /^cubic-bezier\(\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*\)$/;
const MAX_LOOPS = 4;
const MAX_LOOP_KEYFRAMES = 6;
const LAYER_TYPES = ['image', 'frames', 'lottie', 'model'] as const;
const CAPTION_POSITIONS = Object.keys(ANCHORS);

/** Media types each runtime layer accepts */
const RUNTIME_MIMES: Record<'lottie' | 'model', string> = { lottie: 'application/json', model: 'model/gltf-binary' };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: unknown): number | undefined => {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(number) ? number : undefined;
};

/** A progress value from 0 to 1; anything else gives the fallback. */
export function sceneProgress(value: unknown, fallback = 0): number {
  const number = finite(value);
  return number === undefined ? fallback : clamp(number, 0, 1);
}

/** The curve of cubic-bezier(x1, y1, x2, y2), solved for x as CSS does. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    // Newton first, bisection when the slope is too flat
    let t = x;
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x;
      if (Math.abs(error) < 1e-6) return sampleY(t);
      const slope = slopeX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    let low = 0, high = 1;
    t = x;
    for (let i = 0; i < 30 && high - low > 1e-6; i++) {
      if (sampleX(t) < x) low = t; else high = t;
      t = (low + high) / 2;
    }
    return sampleY(t);
  };
}

const curves = new Map<string, (t: number) => number>();

/** Whether a value is an easing scenes understand. */
export function isSceneEasing(value: unknown): value is SceneEasing {
  if (typeof value !== 'string') return false;
  if ((PRESETS as readonly string[]).includes(value)) return true;
  const match = BEZIER.exec(value);
  if (!match) return false;
  const [x1, y1, x2, y2] = match.slice(1).map(Number);
  return x1 >= 0 && x1 <= 1 && x2 >= 0 && x2 <= 1 && y1 >= -2 && y1 <= 3 && y2 >= -2 && y2 <= 3;
}

function bounceOut(t: number): number {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
}

/** An easing applied to t from 0 to 1. Unknown easings are ease-in-out. */
export function sceneEase(easing: string | undefined, t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  switch (easing) {
    case 'linear': return t;
    case 'ease-in': return t * t;
    case 'ease-out': return 1 - (1 - t) * (1 - t);
    case 'step': return 0;
    case 'back-in': case 'back-out': case 'back-in-out': break;
    case 'bounce-out': return bounceOut(t);
    case 'elastic-out': return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    // An under-damped spring that settles at t = 1
    case 'spring': return 1 - Math.exp(-7 * t) * Math.cos(3 * Math.PI * t) * (1 - t);
    case undefined: case 'ease-in-out': return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }
  const curve = curveOf(easing);
  return curve ? curve(t) : sceneEase('ease-in-out', t);
}

function curveOf(easing: string): ((t: number) => number) | undefined {
  let curve = curves.get(easing);
  if (curve) return curve;
  const named: Record<string, [number, number, number, number]> = {
    'back-in': [0.36, 0, 0.66, -0.56], 'back-out': [0.34, 1.56, 0.64, 1], 'back-in-out': [0.68, -0.6, 0.32, 1.6],
  };
  const points = named[easing] ?? (isSceneEasing(easing) ? BEZIER.exec(easing)?.slice(1).map(Number) as [number, number, number, number] | undefined : undefined);
  if (!points) return undefined;
  curve = cubicBezier(...points);
  if (curves.size < 200) curves.set(easing, curve);
  return curve;
}

/** Interpolates the props of complete keyframes at a position. */
function interpolate<T extends { [K in keyof T]: number }>(frames: Array<{ at: number; easing?: string; state: T }>, at: number, props: Array<keyof T>): T {
  if (at <= frames[0].at) return { ...frames[0].state };
  const last = frames[frames.length - 1];
  if (at >= last.at) return { ...last.state };
  const next = frames.findIndex((f) => f.at > at);
  const from = frames[next - 1];
  const to = frames[next];
  const t = sceneEase(to.easing, (at - from.at) / (to.at - from.at));
  const result = { ...from.state };
  for (const prop of props) (result as Record<keyof T, number>)[prop] = from.state[prop] + (to.state[prop] - from.state[prop]) * t;
  return result;
}

/** Keyframes made complete: every property carried forward from the previous one. */
function complete<T extends { [K in keyof T]: number }>(list: Array<Record<string, unknown> & { at: number; easing?: string }>, defaults: T, props: Array<keyof T>) {
  let previous = { ...defaults };
  return list.map((k) => {
    const state = { ...previous };
    for (const prop of props) {
      const value = k[prop as string];
      if (typeof value === 'number') (state as Record<keyof T, number>)[prop] = value;
    }
    previous = state;
    return { at: k.at, easing: k.easing ?? 'ease-in-out', state };
  });
}

/**
 * The state of a layer at a scene progress.
 *
 * A property not set by a keyframe keeps its value from the previous one
 * (defaults: x 0, y 0, scales 1, angles 0, opacity 1, progress 0). Between
 * two keyframes values follow the second keyframe's easing; before the
 * first and after the last, the nearest keyframe applies. When no keyframe
 * sets `progress`, the layer's own animation follows the scene progress.
 */
export function sceneLayerState(keyframes: unknown, sceneAt: number): SceneLayerState {
  const at = sceneProgress(sceneAt);
  const list = sceneKeyframes(keyframes).sort((a, b) => a.at - b.at);
  if (list.length === 0) return { ...DEFAULTS, progress: at };
  const ownProgress = list.some((k) => k.progress !== undefined);
  const result = interpolate(complete(list as any, DEFAULTS, PROPS), at, PROPS);
  return ownProgress ? result : { ...result, progress: at };
}

/** Position from 0 to 1 inside a repeating cycle of `duration` ms, `elapsed` ms after it started. */
export function sceneCycle(elapsed: number, duration: number, mode: 'loop' | 'pingpong'): number {
  if (!(elapsed > 0) || !(duration > 0)) return 0;
  const cycles = elapsed / duration;
  if (mode === 'pingpong') {
    const phase = cycles % 2;
    return phase <= 1 ? phase : 2 - phase;
  }
  return cycles % 1;
}

/**
 * A layer's state with its loop tracks added: translation and angles add,
 * scales and opacity multiply. `time` is the ms since the scene started
 * playing loops; without it (the still frame) every loop rests at frame 0.
 */
export function sceneLoopState(base: SceneLayerState, loops: SceneLoop[], sceneAt: number, time?: number): SceneLayerState {
  if (loops.length === 0) return base;
  const out = { ...base };
  const at = sceneProgress(sceneAt);
  for (const loop of loops) {
    if (loop.keyframes.length === 0) continue;
    const running = time !== undefined && at >= loop.active_from && at <= loop.active_to;
    const t = running ? sceneCycle(time - loop.delay, loop.duration, loop.mode) : 0;
    const state = interpolate(complete(loop.keyframes as any, DEFAULTS, PROPS), t, PROPS);
    for (const prop of ADDED) out[prop] += state[prop];
    for (const prop of MULTIPLIED) out[prop] *= state[prop];
  }
  out.opacity = clamp(out.opacity, 0, 1);
  return out;
}

/**
 * The camera at a scene progress (ADR 17): position in percent of the stage
 * and zoom. With `bounds` "stage" (the default, ADR 25) the camera stays on
 * the stage: at zoom z the view is 100 / z % of the stage, so its centre
 * moves at most 50 - 50 / z % from the middle (none at zoom 1 or below).
 * "free" lets it pan past the edges.
 */
export function sceneCameraState(camera: unknown, sceneAt: number, bounds: 'stage' | 'free' = 'stage'): SceneCameraState {
  const list = (Array.isArray(camera) ? camera : []).flatMap((k): Array<{ at: number; x?: number; y?: number; zoom?: number; easing?: string }> => {
    const at = finite(k?.at);
    if (at === undefined) return [];
    const x = finite(k.x), y = finite(k.y), zoom = finite(k.zoom);
    return [{
      at: sceneProgress(at),
      x: x === undefined ? undefined : clamp(x, -200, 200),
      y: y === undefined ? undefined : clamp(y, -200, 200),
      zoom: zoom === undefined ? undefined : clamp(zoom, 0.5, 4),
      easing: isSceneEasing(k.easing) ? k.easing : undefined,
    }];
  }).sort((a, b) => a.at - b.at);
  if (list.length === 0) return { ...CAMERA_DEFAULTS };
  const state = interpolate(complete(list as any, CAMERA_DEFAULTS, ['x', 'y', 'zoom']), sceneProgress(sceneAt), ['x', 'y', 'zoom']);
  if (bounds === 'free') return state;
  const limit = Math.max(0, 50 - 50 / state.zoom);
  // + 0 turns -0 into 0
  return { x: clamp(state.x, -limit, limit) + 0, y: clamp(state.y, -limit, limit) + 0, zoom: state.zoom };
}

/** `camera_bounds` of a scene: "stage" unless "free". */
export function sceneCameraBounds(value: unknown): 'stage' | 'free' {
  return value === 'free' ? 'free' : 'stage';
}

/**
 * The camera as seen by a layer at a depth from -1 (near) to 1 (far): the
 * far background barely moves, the near foreground moves twice as much.
 */
export function sceneCameraTransform(camera: SceneCameraState, depth: number): string | undefined {
  const f = 1 - clamp(depth, -1, 1);
  const zoom = round(1 + (camera.zoom - 1) * f);
  const x = round(-camera.x * f);
  const y = round(-camera.y * f);
  if (zoom === 1 && x === 0 && y === 0) return undefined;
  return `scale(${zoom}) translate(${x}cqw, ${y}cqh)`;
}

/** Index of the frame shown at a layer progress. */
export function sceneFrame(progress: number, count: number): number {
  return count <= 1 ? 0 : Math.round(sceneProgress(progress) * (count - 1));
}

/** Index of the frame shown by a layer that plays at `fps`, `elapsed` ms after it started. */
export function scenePlaybackFrame(elapsed: number, fps: number, count: number, mode: 'loop' | 'pingpong'): number {
  if (count <= 1 || !(elapsed > 0)) return 0;
  const step = Math.floor((elapsed * clamp(fps, 1, 60)) / 1000);
  if (mode === 'pingpong') {
    const period = 2 * count - 2;
    const phase = step % period;
    return phase < count ? phase : period - phase;
  }
  return step % count;
}

/** Whether a caption shown from `from` to `to` is visible at a scene progress. */
export function sceneCaptionVisible(from: number, to: number, at: number): boolean {
  return at >= from && at <= to;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Keyframes reduced to their known numeric fields and easing, as the behaviour reads them from data-keyframes. */
function sceneKeyframes(keyframes: unknown, props: Animated[] = PROPS): SceneKeyframe[] {
  return (Array.isArray(keyframes) ? keyframes : []).flatMap((k): SceneKeyframe[] => {
    const at = finite(k?.at);
    if (at === undefined) return [];
    const out: SceneKeyframe = { at: sceneProgress(at) };
    for (const prop of props) {
      const value = finite(k[prop]);
      if (value !== undefined) out[prop] = round(clamp(value, ...BOUNDS[prop]));
    }
    if (isSceneEasing(k.easing)) out.easing = k.easing;
    return [out];
  });
}

/** Loop tracks of a layer, cleaned and bounded. */
export function sceneLoops(loops: unknown): SceneLoop[] {
  return (Array.isArray(loops) ? loops : []).slice(0, MAX_LOOPS).flatMap((loop): SceneLoop[] => {
    const keyframes = sceneKeyframes(loop?.keyframes, PROPS.filter((p) => p !== 'progress')).sort((a, b) => a.at - b.at).slice(0, MAX_LOOP_KEYFRAMES);
    if (keyframes.length === 0) return [];
    return [{
      duration: clamp(Math.round(finite(loop.duration) ?? 1000), 100, 30000),
      mode: loop.mode === 'pingpong' ? 'pingpong' : 'loop',
      delay: clamp(Math.round(finite(loop.delay) ?? 0), 0, 30000),
      active_from: sceneProgress(loop.active_from, 0),
      active_to: sceneProgress(loop.active_to, 1),
      keyframes,
    }];
  });
}

/** The custom properties a layer reads its motion from, for a state. Axis scales and skew only when set. */
export function sceneLayerVars(state: SceneLayerState): Array<[name: string, value: string]> {
  const vars: Array<[string, string]> = [
    ['--lpb-scene-x', String(round(state.x))], ['--lpb-scene-y', String(round(state.y))], ['--lpb-scene-s', String(round(state.scale))],
    ['--lpb-scene-r', String(round(state.rotate))], ['--lpb-scene-o', String(round(state.opacity))],
  ];
  if (round(state.scale_x) !== 1) vars.push(['--lpb-scene-sx', String(round(state.scale_x))]);
  if (round(state.scale_y) !== 1) vars.push(['--lpb-scene-sy', String(round(state.scale_y))]);
  if (round(state.skew_x) !== 0) vars.push(['--lpb-scene-k', String(round(state.skew_x))]);
  return vars;
}

/** The ratio of a scene's `aspect` (e.g. "16:10"), or undefined for none. */
export function sceneAspect(value: unknown): [number, number] | undefined {
  const match = typeof value === 'string' ? /^([1-9]\d?):([1-9]\d?)$/.exec(value) : null;
  if (!match) return undefined;
  const w = Number(match[1]), h = Number(match[2]);
  return w <= 32 && h <= 32 ? [w, h] : undefined;
}

function runtimeMedia(media: Media | null, type: 'lottie' | 'model'): string | undefined {
  return media?.url && media.mime_type === RUNTIME_MIMES[type] ? media.url : undefined;
}

/** The point a layer scales and turns around, in percent of its own box; undefined for the centre. */
function sceneOrigin(origin: any): string | undefined {
  const x = clamp(finite(origin?.x) ?? 50, -100, 200);
  const y = clamp(finite(origin?.y) ?? 50, -100, 200);
  return x === 50 && y === 50 ? undefined : `${round(x)}% ${round(y)}%`;
}

export const scene: WidgetRenderer = (c, ctx) => {
  const layers: any[] = Array.isArray(c.layers) ? c.layers : [];
  if (layers.length === 0) return null;

  const trigger = pick(c.trigger, ['scroll', 'enter', 'loop'] as const, 'scroll');
  const duration = clamp(Math.round(finite(c.duration) ?? 4000), 300, 30000);
  const staticAt = sceneProgress(c.static_at, 1);
  const background = colorValue(c.background_color);
  const aspect = sceneAspect(c.aspect);
  const fill = aspect ? colorValue(c.aspect_fill) ?? background : undefined;
  const camera = Array.isArray(c.camera) && c.camera.length ? c.camera : undefined;
  const bounds = sceneCameraBounds(c.camera_bounds);
  const cameraAt = camera ? sceneCameraState(camera, staticAt, bounds) : undefined;
  const align = pick(c.stage_align, ['top', 'center', 'bottom'] as const, 'top');
  const style = [
    `--lpb-scene-length:${length(c.scroll_length, '150vh')}`,
    background && `--lpb-scene-bg:${background}`,
    aspect && `--lpb-scene-ratio:${aspect[0]} / ${aspect[1]}`,
    fill && `--lpb-scene-fill:${fill}`,
  ].filter(Boolean).join(';');
  const label = typeof c.label === 'string' && c.label.trim() !== '' ? c.label.trim() : undefined;
  const captions: any[] = Array.isArray(c.captions) ? c.captions.filter((caption: any) => typeof caption?.text === 'string' && caption.text !== '') : [];

  const layerNodes = layers.map((layer, i): VNode | null => {
    const type = pick(layer?.type, LAYER_TYPES, 'image');
    const loops = sceneLoops(layer?.loops);
    const playback = type === 'frames' ? pick(layer?.playback, ['progress', 'loop', 'pingpong'] as const, 'progress') : 'progress';
    const state = sceneLoopState(sceneLayerState(layer?.keyframes, staticAt), loops, staticAt);
    const z = clamp(Math.round(finite(layer?.z) ?? 0), 0, 100);
    const depth = clamp(finite(layer?.depth) ?? 0, -1, 1);
    const origin = sceneOrigin(layer?.origin);
    const alt = typeof layer?.alt === 'string' ? layer.alt : undefined;
    const keyframes = sceneKeyframes(layer?.keyframes);
    const styles = sceneLayerVars(state).map(([name, value]) => `${name}:${value}`);
    if (origin) styles.push(`--lpb-scene-origin:${origin}`);
    // With a camera, the stacking order belongs to the camera wrapper
    if (z && !camera) styles.push(`z-index:${z}`);
    const attrs = {
      class: cx('lpb-scene__layer', `lpb-scene__layer--${type}`), 'data-layer': i, 'data-type': type,
      'data-keyframes': keyframes.length ? JSON.stringify(keyframes) : undefined,
      'data-loops': loops.length ? JSON.stringify(loops) : undefined,
      'data-playback': playback !== 'progress' ? playback : undefined,
      'data-fps': playback !== 'progress' ? clamp(Math.round(finite(layer?.fps) ?? 12), 1, 60) : undefined,
      style: styles.join(';'),
    };
    // Eager on the first screen, lazy further down (ADR 27); layers never take the high fetch priority
    const sizes = sceneLayerSizes(layer?.placements);
    const img = (media: Media | null, extra: Record<string, AttrValue> = {}, deferred = false) => isImage(media)
      ? ctx.img(media, { alt: mediaAlt(media, alt), ...extra }, { deferred, lcp: false, defaultSizes: sizes })
      : null;

    let node: VNode | null;
    if (type === 'frames') {
      const frames = (Array.isArray(layer?.frames) ? layer.frames : []).map((frame: any) => ctx.media(frame?.image)).filter(isImage);
      if (frames.length === 0) return null;
      const active = playback === 'progress' ? sceneFrame(state.progress, frames.length) : 0;
      node = h('div', { ...attrs, 'data-frames': frames.length },
        frames.map((media: Media, f: number) => img(media, {
          // Hidden frames are out of the accessibility tree (visibility: hidden), so each keeps its own alt
          class: cx('lpb-scene__frame', f === active && 'is-active'), 'data-frame': f,
        }, f !== 0 && f !== active)));
    } else if (type === 'lottie' || type === 'model') {
      const poster = ctx.media(layer?.poster);
      const src = runtimeMedia(ctx.media(layer?.media), type);
      const clip = type === 'model' && typeof layer?.clip === 'string' && layer.clip !== '' ? layer.clip : undefined;
      if (!isImage(poster) && !src) return null;
      node = h('div', { ...attrs, 'data-src': src, 'data-clip': clip },
        img(poster, { class: 'lpb-scene__poster' }),
        h('div', { class: 'lpb-scene__runtime', 'aria-hidden': 'true' }));
    } else {
      const media = img(ctx.media(layer?.media));
      node = media ? h('div', attrs, media) : null;
    }
    if (!node || !cameraAt) return node;
    const transform = sceneCameraTransform(cameraAt, depth);
    return h('div', {
      class: 'lpb-scene__cam', 'data-depth': depth || undefined,
      style: [transform && `transform:${transform}`, z && `z-index:${z}`].filter(Boolean).join(';') || undefined,
    }, node);
  });

  const captionNodes = captions.map((caption, i) => {
    const position = pick(caption.position, CAPTION_POSITIONS, 'bottom');
    const from = sceneProgress(caption.from, 0);
    const to = sceneProgress(caption.to, 1);
    return h('div', {
      class: cx('lpb-scene__caption', `lpb-scene__caption--${position}`, sceneCaptionVisible(from, to, staticAt) && 'is-visible'),
      'data-caption': i, 'data-from': from, 'data-to': to, 'aria-hidden': 'true',
    }, ctx.richText(caption.text, 'div', 'lpb-rich-text'));
  });
  const content = [layerNodes, captionNodes];

  return h('figure', {
    class: cx('lpb-scene', `lpb-scene--${trigger}`, aspect && 'lpb-scene--aspect', align !== 'top' && `lpb-scene--align-${align}`), 'data-lpb': 'scene', 'data-trigger': trigger,
    'data-duration': duration, 'data-static-at': staticAt, 'data-camera': camera ? JSON.stringify(camera) : undefined,
    'data-camera-bounds': camera && bounds === 'free' ? 'free' : undefined, style,
  },
    h('div', { class: 'lpb-scene__stage', role: label ? 'img' : undefined, 'aria-label': label },
      // With an aspect, layers and captions live in a box of that ratio; the stage around it shows the bands
      aspect ? h('div', { class: 'lpb-scene__box' }, content) : content),
    captions.length ? h('figcaption', { class: 'lpb-scene__captions' }, captions.map((caption) => ctx.richText(caption.text, 'div', 'lpb-scene__text lpb-rich-text'))) : null);
};

/** `sizes` of a layer's images (ADR 27): its base placement width as a share of the viewport. */
function sceneLayerSizes(placements: unknown): string {
  const list = Array.isArray(placements) ? (placements as any[]) : [];
  const base = list.find((p) => !p?.breakpoint) ?? list[0];
  if (!base || base.fit === 'cover') return '100vw';
  const width = length(base.width, '80%');
  const match = /^(\d+(?:\.\d+)?)(%|vw|px)$/.exec(width);
  if (!match) return '100vw';
  return match[2] === 'px' ? width : `${match[1]}vw`;
}

/** Position declarations of a caption at an anchor, resetting the other sides. */
function captionPosition(position: string): string {
  const [x, y] = ANCHORS[position] ?? ANCHORS.bottom;
  const side = (value: string, start: string, end: string) =>
    value === '0%' ? `${start}:0;${end}:auto` : value === '100%' ? `${start}:auto;${end}:0` : `${start}:50%;${end}:auto`;
  const shift = (value: string) => (value === '50%' ? '-50%' : '0');
  return `${side(x, 'left', 'right')};${side(y, 'top', 'bottom')};translate:${shift(x)} ${shift(y)}`;
}

/**
 * CSS of the layer placements of one scene instance (custom properties on
 * each layer) and of caption positions by breakpoint (ADR 25), base rules
 * first and narrower breakpoints last.
 */
export function sceneCss(selector: string, config: Record<string, unknown> | undefined, breakpoints: Breakpoints): string {
  const layers = Array.isArray(config?.layers) ? (config!.layers as any[]) : [];
  const rules: PlacementRule[] = [];
  layers.forEach((layer, i) => {
    rules.push(...placementRules(`${selector} .lpb-scene__layer[data-layer="${i}"]`, layer?.placements, breakpoints, 'lpb-scene'));
  });
  // Captions are numbered as rendered: those with text only
  const captions = Array.isArray(config?.captions) ? (config!.captions as any[]).filter((caption) => typeof caption?.text === 'string' && caption.text !== '') : [];
  captions.forEach((caption, i) => {
    const seen = new Set<string>();
    for (const entry of Array.isArray(caption?.positions) ? (caption.positions as any[]) : []) {
      const key = typeof entry?.breakpoint === 'string' ? entry.breakpoint : '';
      // One entry per breakpoint, of a breakpoint the site has, with a known position
      if (seen.has(key) || !Object.prototype.hasOwnProperty.call(breakpoints, key) || !CAPTION_POSITIONS.includes(entry?.position)) continue;
      seen.add(key);
      const width = breakpoints[key] ?? null;
      if (width !== null && !Number.isFinite(Number(width))) continue;
      rules.push({ width, css: `${selector} .lpb-scene__caption[data-caption="${i}"]{${captionPosition(entry.position)}}` });
    }
  });
  return placementCss(rules);
}
