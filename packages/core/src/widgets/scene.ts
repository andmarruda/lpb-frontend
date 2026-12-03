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
 * -r, -o) and its placement from treeCss (sceneCss). Lottie and model layers
 * render their poster; the behaviour hands them to runtimes registered with
 * registerSceneLayer.
 */
import type { Breakpoints, Media } from '../types.js';
import { cx, h, type VNode } from '../vnode.js';
import { mediaAlt, type WidgetRenderer } from './context.js';
import { length, placementCss, placementRules, type PlacementRule } from './placement.js';
import { colorValue, dimension, isImage, pick } from './scrollytelling.js';

export type SceneEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'step';

export interface SceneKeyframe {
  at: number;
  x?: number;
  y?: number;
  scale?: number;
  rotate?: number;
  opacity?: number;
  progress?: number;
  easing?: SceneEasing;
}

export interface SceneLayerState {
  /** Translation in percent of the scene's width */
  x: number;
  /** Translation in percent of the scene's height */
  y: number;
  scale: number;
  /** Degrees */
  rotate: number;
  opacity: number;
  /** Position inside the layer's own animation (frames, Lottie, model), 0 to 1 */
  progress: number;
}

type Animated = keyof SceneLayerState;

const PROPS: Animated[] = ['x', 'y', 'scale', 'rotate', 'opacity', 'progress'];
const DEFAULTS: SceneLayerState = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, progress: 0 };
const BOUNDS: Record<Animated, [number, number]> = {
  x: [-200, 200], y: [-200, 200], scale: [0, 10], rotate: [-3600, 3600], opacity: [0, 1], progress: [0, 1],
};
const EASINGS: readonly SceneEasing[] = ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'step'];
export const SCENE_LAYER_TYPES = ['image', 'frames', 'lottie', 'model'] as const;
export type SceneLayerType = (typeof SCENE_LAYER_TYPES)[number];

/** Media types each runtime layer accepts */
export const SCENE_LAYER_MIMES: Record<'lottie' | 'model', string> = { lottie: 'application/json', model: 'model/gltf-binary' };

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

export function ease(easing: SceneEasing, t: number): number {
  switch (easing) {
    case 'linear': return t;
    case 'ease-in': return t * t;
    case 'ease-out': return 1 - (1 - t) * (1 - t);
    case 'step': return t < 1 ? 0 : 1;
    default: return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }
}

/**
 * The state of a layer at a scene progress.
 *
 * A property not set by a keyframe keeps its value from the previous one
 * (defaults: 0, 0, 1, 0, 1, 0). Between two keyframes values follow the
 * second keyframe's easing; before the first and after the last, the
 * nearest keyframe applies. When no keyframe sets `progress`, the layer's
 * own animation follows the scene progress.
 */
export function sceneLayerState(keyframes: unknown, sceneAt: number): SceneLayerState {
  const at = sceneProgress(sceneAt);
  const list = sceneKeyframes(keyframes).sort((a, b) => a.at - b.at);

  const ownProgress = list.some((k) => k.progress !== undefined);
  if (list.length === 0) return { ...DEFAULTS, progress: at };

  // Carry every property forward so each keyframe is complete
  let previous: SceneLayerState = { ...DEFAULTS };
  const frames = list.map((k) => {
    const state = { ...previous };
    for (const prop of PROPS) {
      const value = k[prop];
      if (value !== undefined) state[prop] = value;
    }
    previous = state;
    return { at: k.at, easing: k.easing ?? 'ease-in-out', state };
  });

  let result: SceneLayerState;
  if (at <= frames[0].at) result = frames[0].state;
  else if (at >= frames[frames.length - 1].at) result = frames[frames.length - 1].state;
  else {
    const next = frames.findIndex((f) => f.at > at);
    const from = frames[next - 1];
    const to = frames[next];
    const t = ease(to.easing, (at - from.at) / (to.at - from.at));
    result = { ...from.state };
    for (const prop of PROPS) result[prop] = from.state[prop] + (to.state[prop] - from.state[prop]) * t;
  }
  return ownProgress ? { ...result } : { ...result, progress: at };
}

/** Index of the frame shown at a layer progress. */
export function sceneFrame(progress: number, count: number): number {
  return count <= 1 ? 0 : Math.round(sceneProgress(progress) * (count - 1));
}

/** Whether a caption is shown at a scene progress. */
export function sceneCaptionVisible(caption: { from?: unknown; to?: unknown } | null | undefined, at: number): boolean {
  return at >= sceneProgress(caption?.from, 0) && at <= sceneProgress(caption?.to, 1);
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Keyframes reduced to their known numeric fields and easing, as the behaviour reads them from data-keyframes. */
export function sceneKeyframes(keyframes: unknown): SceneKeyframe[] {
  return (Array.isArray(keyframes) ? keyframes : []).flatMap((k): SceneKeyframe[] => {
    const at = finite(k?.at);
    if (at === undefined) return [];
    const out: SceneKeyframe = { at: sceneProgress(at) };
    for (const prop of PROPS) {
      const value = finite(k[prop]);
      if (value !== undefined) out[prop] = round(clamp(value, ...BOUNDS[prop]));
    }
    if (EASINGS.includes(k.easing)) out.easing = k.easing;
    return [out];
  });
}

/** The custom properties of a layer state, as an inline style. */
export function sceneLayerStyle(state: SceneLayerState): string {
  return `--lpb-scene-x:${round(state.x)};--lpb-scene-y:${round(state.y)};--lpb-scene-s:${round(state.scale)};--lpb-scene-r:${round(state.rotate)};--lpb-scene-o:${round(state.opacity)}`;
}

function runtimeMedia(media: Media | null, type: 'lottie' | 'model'): string | undefined {
  return media?.url && media.mime_type === SCENE_LAYER_MIMES[type] ? media.url : undefined;
}

export const scene: WidgetRenderer = (c, ctx) => {
  const layers: any[] = Array.isArray(c.layers) ? c.layers : [];
  if (layers.length === 0) return null;

  const trigger = pick(c.trigger, ['scroll', 'enter', 'loop'] as const, 'scroll');
  const duration = clamp(Math.round(finite(c.duration) ?? 4000), 300, 30000);
  const staticAt = sceneProgress(c.static_at, 1);
  const background = colorValue(c.background_color);
  const style = [
    `--lpb-scene-height:${length(c.height, '100vh')}`,
    `--lpb-scene-length:${length(c.scroll_length, '150vh')}`,
    background && `--lpb-scene-bg:${background}`,
  ].filter(Boolean).join(';');
  const label = typeof c.label === 'string' && c.label.trim() !== '' ? c.label.trim() : undefined;
  const backdrop = ctx.media(c.background);
  const captions: any[] = Array.isArray(c.captions) ? c.captions.filter((caption: any) => typeof caption?.text === 'string' && caption.text !== '') : [];

  const layerNodes = layers.map((layer, i): VNode | null => {
    const type = pick(layer?.type, SCENE_LAYER_TYPES, 'image');
    const state = sceneLayerState(layer?.keyframes, staticAt);
    const z = clamp(Math.round(finite(layer?.z) ?? 0), 0, 100);
    const alt = typeof layer?.alt === 'string' ? layer.alt : undefined;
    const keyframes = sceneKeyframes(layer?.keyframes);
    const attrs = {
      class: cx('lpb-scene__layer', `lpb-scene__layer--${type}`), 'data-layer': i, 'data-type': type,
      'data-keyframes': keyframes.length ? JSON.stringify(keyframes) : undefined,
      style: `${sceneLayerStyle(state)}${z ? `;z-index:${z}` : ''}`,
    };
    const img = (media: Media | null, extra: Record<string, unknown> = {}) => isImage(media)
      ? h('img', { src: media.url, alt: mediaAlt(media, alt), width: dimension(media.meta?.['width']), height: dimension(media.meta?.['height']), decoding: 'async', ...extra })
      : null;

    if (type === 'frames') {
      const frames = (Array.isArray(layer?.frames) ? layer.frames : []).map((frame: any) => ctx.media(frame?.image)).filter(isImage);
      if (frames.length === 0) return null;
      const active = sceneFrame(state.progress, frames.length);
      return h('div', { ...attrs, 'data-frames': frames.length },
        frames.map((media: Media, f: number) => img(media, {
          class: cx('lpb-scene__frame', f === active && 'is-active'), 'data-frame': f,
          alt: f === active ? mediaAlt(media, alt) : '', loading: f === 0 || f === active ? undefined : 'lazy',
        })));
    }
    if (type === 'lottie' || type === 'model') {
      const poster = ctx.media(layer?.poster);
      const src = runtimeMedia(ctx.media(layer?.media), type);
      const clip = type === 'model' && typeof layer?.clip === 'string' && layer.clip !== '' ? layer.clip : undefined;
      if (!isImage(poster) && !src) return null;
      return h('div', { ...attrs, 'data-src': src, 'data-clip': clip },
        img(poster, { class: 'lpb-scene__poster' }),
        h('div', { class: 'lpb-scene__runtime', 'aria-hidden': 'true' }));
    }
    const media = img(ctx.media(layer?.media));
    return media ? h('div', attrs, media) : null;
  });

  return h('figure', {
    class: cx('lpb-scene', `lpb-scene--${trigger}`), 'data-lpb': 'scene', 'data-trigger': trigger,
    'data-duration': duration, 'data-static-at': staticAt, style,
  },
    h('div', { class: 'lpb-scene__stage', role: label ? 'img' : undefined, 'aria-label': label },
      isImage(backdrop) ? h('img', { class: 'lpb-scene__background', src: backdrop.url, alt: '', decoding: 'async' }) : null,
      layerNodes,
      captions.map((caption, i) => {
        const position = pick(caption.position, ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const, 'bottom');
        return h('div', {
          class: cx('lpb-scene__caption', `lpb-scene__caption--${position}`, sceneCaptionVisible(caption, staticAt) && 'is-visible'),
          'data-caption': i, 'data-from': sceneProgress(caption.from, 0), 'data-to': sceneProgress(caption.to, 1), 'aria-hidden': 'true',
        }, ctx.richText(caption.text, 'div', 'lpb-rich-text'));
      })),
    captions.length ? h('figcaption', { class: 'lpb-scene__captions' }, captions.map((caption) => ctx.richText(caption.text, 'div', 'lpb-scene__text lpb-rich-text'))) : null);
};

/**
 * CSS of the layer placements of one scene instance (custom properties on
 * each layer), base rules first and narrower breakpoints last.
 */
export function sceneCss(selector: string, config: Record<string, unknown> | undefined, breakpoints: Breakpoints): string {
  const layers = Array.isArray(config?.layers) ? (config!.layers as any[]) : [];
  const rules: PlacementRule[] = [];
  layers.forEach((layer, i) => {
    rules.push(...placementRules(`${selector} .lpb-scene__layer[data-layer="${i}"]`, layer?.placements, breakpoints, 'lpb-scene'));
  });
  return placementCss(rules);
}
