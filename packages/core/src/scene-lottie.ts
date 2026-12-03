/**
 * Lottie layers for animated scenes (ADR 15). Import once to enable them:
 *
 *     import '@andmarruda/lpb-core/scene-lottie';
 *
 * Requires the optional peer dependency `lottie-web`. The runtime is loaded
 * with a dynamic import, so bundlers put it in its own chunk, downloaded
 * only when a page shows a Lottie layer.
 *
 * Only the light build is used: the full build evaluates After Effects
 * expressions with eval(), and scene files come from uploads. Bake
 * expressions in After Effects before exporting.
 */
import { registerSceneLayer, type SceneLayerController } from './scene-behavior.js';

registerSceneLayer('lottie', async (container, { src }): Promise<SceneLayerController> => {
  const { default: lottie } = await import('lottie-web/build/player/lottie_light.js');
  const animation = lottie.loadAnimation({
    container, path: src, renderer: 'svg', loop: false, autoplay: false,
    rendererSettings: { preserveAspectRatio: 'xMidYMid meet', progressiveLoad: true },
  });
  try {
    await new Promise<void>((resolve, reject) => {
      animation.addEventListener('DOMLoaded', () => resolve());
      animation.addEventListener('data_failed', () => reject(new Error(`Lottie animation ${src} could not be loaded.`)));
    });
  } catch (error) {
    animation.destroy();
    throw error;
  }
  const last = Math.max(0, animation.totalFrames - 1);
  return {
    seek: (progress) => animation.goToAndStop(Math.min(1, Math.max(0, progress)) * last, true),
    destroy: () => animation.destroy(),
  };
});
