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
(`{ progress, hold? }`, 0 to 1). With `hold: true` a scroll-driven scene
shows that moment without scrolling and ignores the scroll until
`lpb:scene-release`. Other runtimes can be added with
`registerSceneLayer(type, factory)`. Set a scene's height with
`--lpb-scene-height` in its styles (default `100vh`).

Motion (ADR 17 of the Laravel package):

- **Easing**: `linear`, `ease-in`, `ease-out`, `ease-in-out`, `step`,
  `back-in` (anticipate), `back-out` (overshoot), `back-in-out`,
  `bounce-out`, `elastic-out`, `spring`, or `cubic-bezier(x1, y1, x2, y2)`.
- **Keyframes**: `scale_x` and `scale_y` multiply `scale` (squash and
  stretch); `skew_x` leans a layer. A layer's `origin` (`{ x, y }` in
  percent of its box) is the point it scales and turns around.
- **Loops**: up to 3 tracks per layer that repeat in time (`duration`,
  `loop` or `pingpong`, `delay`, `active_from` / `active_to`), added to
  the scroll-driven motion.
- **Frames** play at their own speed with `playback: loop | pingpong` and
  `fps`.
- **Stage**: `aspect` (`16:10`, …) keeps a fixed ratio with bands of
  `aspect_fill`; `camera` keyframes (`x`, `y`, `zoom`) move the whole
  scene, and each layer's `depth` (-1 near to 1 far) gives parallax.

Stills for screenshots (ADR 20): open a page with `#lpb-still=<node id>@0.3`
(or `#lpb-still=@0.3` for every scene). That scene is shown at that
moment, without pinning, and `<html data-lpb-ready="1">` is set once the
images on screen have decoded.

## Live build mode

Show a page being built in real time, for example by an AI agent, or build
a finished page again as a replay (ADR 16 of the Laravel package). The
framework packages wrap this in `<LpbLive>`; the core pieces are:

- `LpbClient`: `startLive(pageId)` returns the signed viewer `url`;
  `saveTree(id, tree, version, narration)`, `sayLive(id, text)`,
  `endLive(id)`.
- `connectLive(url, { onStart, onOps, onEnd })`: Server-Sent Events, with
  polling (`?after={seq}`) when `EventSource` is missing or two streams in
  a row bring nothing.
- `timelineFromTree(tree, narrate?)`: the operations that build a finished
  page, in reading order.
- `applyLiveOp(payload, op)`: the payload after one operation.
- `LivePlayer`: paces operations (catching up after bursts), types text
  with a caret, fades nodes in and out, moves them (FLIP), flashes updates,
  previews scenes and scrollytelling, scrolls to each change, and shows the
  narration. Fixed frames (`16:9`, `9:16`, `1:1`) are laid out at video
  size and scaled to fit, ready for screen recording. With reduced motion,
  changes are applied without animation.
  - A changed scene plays from 0 to 1 (`sceneMs`, default 3000) and then
    stays on its still frame until the finale.
  - `finale`: `'auto'` (default) zooms out over pages up to three screens
    tall (`'overview'`) and tours longer ones (`'tour'`: a steady scroll
    that plays the scroll-driven scenes, `tourSpeed`, `tourMaxMs`).
  - Recording mode (`record: true` or `?record=1`): a 16:9 frame, no cursor
    or scrollbars, larger narration and the `.lpb-live-record` class.
    `player.markers()` and `onMarker` give each operation's start and end
    in ms; Shift+M downloads them as `lpb-live-markers.json`.

Theme it with `--lpb-live-background` and `--lpb-live-panel-width`, and the
`.lpb-live-*` classes in `styles.css`.

## Server rendering

`prerender(payload, options)` returns the page's HTML for `#lpb-app` (ADR 23
of the Laravel package): the scoped CSS in `<style data-lpb-styles>`, then
`<div class="lpb-page">`. It needs no DOM. Widgets rendered by application
components become empty placeholders unless `options.slot` returns their
HTML. Content hidden by interaction (closed panels, other tabs, later
slides, off-canvas content) is in the markup, and scenes are at their still
frame. `isPrerendered(element)` tells a client whether to hydrate.

```ts
import { prerender } from "@andmarruda/lpb-core";

const html = prerender(payload, { breakpoints });
```

MIT © Anderson Arruda
