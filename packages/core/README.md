# @andmarruda/lpb-core

Framework-agnostic core of [Laravel Page Builder](https://github.com/andmarruda/lpb):
the page tree types, the 50 built-in widgets (written once as
framework-neutral virtual nodes), an allowlist HTML sanitiser, scoped CSS
from node styles, interactive behaviours, the editor `TreeStore` and the
`LpbClient` API client. The framework packages
([`@andmarruda/lpb-react`](https://www.npmjs.com/package/@andmarruda/lpb-react),
[`@andmarruda/lpb-vue`](https://www.npmjs.com/package/@andmarruda/lpb-vue),
[`@andmarruda/lpb-svelte`](https://www.npmjs.com/package/@andmarruda/lpb-svelte),
[`@andmarruda/lpb-angular`](https://www.npmjs.com/package/@andmarruda/lpb-angular)) build on it.

```bash
npm install @andmarruda/lpb-core
```

```ts
import '@andmarruda/lpb-core/styles.css';
import { LpbClient, readEmbeddedPayload, TreeStore } from '@andmarruda/lpb-core';

const payload = readEmbeddedPayload();            // view flow (@lpbPayload)
const page = await new LpbClient().page('home');  // headless

// Editors
const client = new LpbClient();
const store = new TreeStore((await client.getPage(id)).tree);
store.insertWidget(store.insertBlock(null, 0), 0, 'heading', { text: 'Hello' });
await client.saveTree(id, store.tree, store.version); // ConflictError / ValidationError
```

Theme the widgets through the `--lpb-*` CSS variables in `styles.css`.

## Animated scenes

The `scene` widget animates image and pose-sequence (frames) layers with no
dependency. Lottie and glTF model layers need a runtime, which is opt-in:
install the optional peer dependency and import its entry point once.
Bundlers put the runtime in its own chunk, downloaded only when a page shows
such a layer; until then, and if it cannot load, the layer's poster is shown.

```bash
npm install lottie-web   # Lottie layers (the light build is used: no After Effects expressions)
npm install three        # glTF (.glb) model layers, e.g. animated characters from Blender
```

```ts
import '@andmarruda/lpb-core/scene-lottie';
import '@andmarruda/lpb-core/scene-model';
```

Scenes dispatch `lpb:scene-progress` and listen to `lpb:scene-seek`
(`{ progress }`, 0 to 1). Other runtimes can be added with
`registerSceneLayer(type, factory)`. Set a scene's height with
`--lpb-scene-height` in its styles (default `100vh`).

MIT © Anderson Arruda
