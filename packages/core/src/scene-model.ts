/**
 * glTF model layers for animated scenes (ADR 15), rendered with three.js.
 * Import once to enable them:
 *
 *     import '@andmarruda/lpb-core/scene-model';
 *
 * Requires the optional peer dependency `three`. The runtime is loaded with
 * a dynamic import, so bundlers put it in its own chunk, downloaded only when
 * a page shows a model layer.
 *
 * Models are framed automatically: a perspective camera looks at the
 * model's bounding box, lit by a hemisphere and a directional light. The
 * layer's clip (or the first animation) is scrubbed by the layer progress.
 * Rendering happens only when progress or size changes. Each layer owns one
 * WebGL context; the behaviour releases it when the scene is far away.
 * Draco-compressed meshes are not supported.
 */
import { registerSceneLayer, type SceneLayerController } from './scene-behavior.js';

registerSceneLayer('model', async (container, { src, clip }): Promise<SceneLayerController> => {
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');

  // Throws without WebGL: the behaviour keeps the poster
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.position.set(3, 5, 4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);
  const releaseContext = () => {
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };

  let gltf;
  try {
    gltf = await new GLTFLoader().loadAsync(src);
  } catch (error) {
    releaseContext();
    throw error;
  }
  const model = gltf.scene;
  scene.add(model);

  // Frame the model: look at the centre of its bounding box from the front
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z) / 2 || 1;
  const distance = (radius / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.15;
  camera.position.set(center.x, center.y, center.z + distance);
  camera.near = distance / 100;
  camera.far = distance * 100;
  camera.lookAt(center);

  // Scrubbed, not played: the action stays paused and its time is set from the progress
  const mixer = new THREE.AnimationMixer(model);
  const animation = gltf.animations.find((item) => item.name === clip) ?? gltf.animations[0];
  const action = animation ? mixer.clipAction(animation) : null;
  if (action) {
    action.play();
    action.paused = true;
  }

  container.appendChild(renderer.domElement);
  const render = () => renderer.render(scene, camera);
  const resize = () => {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
  };
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(container);
  resize();

  return {
    seek(progress) {
      if (action) {
        action.time = Math.min(1, Math.max(0, progress)) * action.getClip().duration;
        mixer.update(0);
      }
      render();
    },
    destroy() {
      observer?.disconnect();
      mixer.stopAllAction();
      model.traverse((object) => {
        const mesh = object as { geometry?: { dispose(): void }; material?: unknown };
        mesh.geometry?.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const material of materials as Array<Record<string, any>>) {
          for (const value of Object.values(material)) if (value && typeof value === 'object' && 'isTexture' in value) value.dispose();
          material.dispose?.();
        }
      });
      releaseContext();
    },
  };
});
