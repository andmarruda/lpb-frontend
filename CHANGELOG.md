# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.0.8] — 2026-12-12

Renders the fixes of the builder report: ADR 24 to 28 of the Laravel
package.

### Added

#### `@andmarruda/lpb-core`
- One node alone for screenshots (ADR 24): `#lpb-only=<node id>` in the
  page URL hides every other top-level block (`display: none`), and fixed
  or sticky elements of the node's block outside it. A scene in the node
  shows unpinned at its still frame. It combines with lpb-still
  (`#lpb-only=…&lpb-still=…@0.6`). `<html>` gets `data-lpb-only-height`
  (the node's height in CSS pixels) with `data-lpb-ready="1"`, or
  `data-lpb-only-missing` and `data-lpb-ready="1"` at once for an unknown
  id. `previewOnly(hash)`.
- Scenes (ADR 25):
  - `camera_bounds: "stage" | "free"`. `sceneCameraState(camera, at,
    bounds = 'stage')` keeps the camera on the stage: at zoom `z` its
    centre moves at most `50 - 50 / z` % from the middle.
    `sceneCameraBounds`.
  - `focus_x` and `focus_y` of placements (0 to 100) become the image's
    `object-position` with `fit: cover`, per breakpoint, in scenes and
    scrollytelling (`--lpb-scene-pos`, `--lpb-scrolly-pos`). Without them
    the anchor sets it, as before.
  - `stage_align: "top" | "center" | "bottom"`: where a pinned scroll
    stage shorter than the screen sits (`lpb-scene--align-center`,
    `lpb-scene--align-bottom`).
  - Captions take `positions: [{ breakpoint, position }]`, emitted by
    `treeCss`.
  - Up to 4 loops per layer.
- Images (ADR 27):
  - Loading by position, from the payload only, so server and client
    markup agree: header blocks (a nav menu, or `position: sticky/fixed`)
    and the first other block load eagerly, and the first image of that
    block gets `fetchpriority="high"`. Every other image is
    `loading="lazy"`, `decoding="async"`. Scene layers are eager on the
    first screen; later slides and frames stay lazy.
  - `priority: "auto" | "high" | "low"` and `sizes` settings on image
    widgets.
  - `width` and `height` from `meta.width` and `meta.height`.
  - `srcset` from `meta.variants` and the original, with `sizes` from the
    layout: gallery and carousel columns, grid columns, scene layer
    width.
  - Widgets get `ctx.place` (top-level block index, header, first block,
    grid columns) and `ctx.img(media, attrs, options)`. `mediaSrcset`,
    `blockPlaces`, `gridColumns`, `isHeaderBlock`.
- A block's `anchor` is written as its element's `id` (ADR 28).
  `blockAnchor`.
- Social network icons in the built-in icon set (ADR 26). `networkIcon`.

#### `@andmarruda/lpb-conformance`
- `featureFixtures` for the new attributes, and `onlyFixture`,
  `visibleBlocks` and `expectedEnhancedHtml` for `#lpb-only`. Fixture
  media have a size and a variant.

### Changed

#### `@andmarruda/lpb-core`
- **The camera is clamped by default** (ADR 25). Scenes that panned past
  the stage now stop at its edge. Set `camera_bounds: "free"` to keep the
  old behaviour.
- **Headings and animated headlines use the widget's font size** (ADR 26).
  The default font and per-tag sizes moved to the wrapper as `:where`
  rules, and the inner element inherits. A node's `font-family` and
  `font-size`, with their breakpoint variants, now apply. An animated
  headline with a node `font-size` was shown at 1.5 to 2 times that size;
  it now shows at that size. The titles of boxes, calls to action and
  price tables inherit the wrapper's font too. A text path without
  `font_size` takes the wrapper's size (24px by default).
- Links in rich text take the surrounding text colour, underlined;
  `--lpb-link-color` changes it (ADR 26).
- Scrollytelling (ADR 26): the `side` layout stacks on phones in every
  mode. A single-class phone rule lost to the two-class side rules, so
  the vertical and horizontal modes kept two columns at 390px. The text
  card reads `--lpb-scrolly-card-bg` and `--lpb-scrolly-card-color`
  instead of a fixed white.
- The price table card has its own surface: `--lpb-color-background` and
  `--lpb-color-text` (ADR 26). `--lpb-color-background` defaults to
  `#fff`.
- Animated headline with `typing` (ADR 26): only the active word takes
  space, and the cursor (`::after`) sits right after it.
- Social icons (ADR 26) show an SVG icon per network, with a generic
  link icon for any other, never letters. Each link is at least 44px; the
  `size` setting is the icon size (24px by default).
- Icon boxes and image boxes with a `link` get `lpb-box--link`: the
  title's link covers the card, and links in the description stay above
  it (ADR 26).
- Node styles keep the case of custom property names (`--name`), which
  widgets now declare as the variables they read (ADR 26).

#### `@andmarruda/lpb-react`
- `fetchpriority` is passed as `fetchPriority`.

## [0.0.7] — 2026-12-10

Server-rendered body of published pages (ADR 23 of the Laravel package).

### Added

#### `@andmarruda/lpb-core`
- `prerender(payload, options): string`: the page's HTML for `#lpb-app`,
  with its scoped CSS, without a DOM. `isPrerendered(element)`.

#### `@andmarruda/lpb-react`, `-vue`, `-svelte`
- `prerender` in a new `/server` entry, with the framework's server
  renderer (Vue's is asynchronous), so application widget components
  render too.
- `mountPage(element, props)` hydrates prerendered markup, or renders.

#### `@andmarruda/lpb-angular`
- `prerender`, the core's renderer re-exported; the component replaces the
  markup instead of hydrating it.

#### `@andmarruda/lpb-conformance`
- `hiddenContentFixtures`, `markupText` and `missingTexts`: content hidden
  by interaction must be in the prerendered markup.

### Changed

#### `@andmarruda/lpb-svelte`
- No empty `<style data-lpb-styles>` when the page has no CSS, as in the
  other packages.

## [0.0.6] — 2026-12-09

Renders language versions of a page and follows the Laravel package
0.1.1-beta.7.

### Added

#### `@andmarruda/lpb-core`
- `PagePayload` gains optional `locale`, `dir` and `alternates` (ADR 22 of
  the Laravel package).
- `renderPage` puts `lang` and `dir` on the page, and widgets get the
  language as `RenderOptions.locale`.
- Counters format their numbers in the page's language with
  `Intl.NumberFormat` (`12.500` in `pt-BR`); without a language, the output
  is unchanged. `formatNumber(value, separator, locale?)`.
- `LpbClient.page(slug, locale?)` reads a language version.

#### `@andmarruda/lpb-react`, `-vue`, `-svelte`, `-angular`
- The page component puts `lang` and `dir` on the page and passes the
  language to widgets.

#### `@andmarruda/lpb-conformance`
- Fixtures of the Laravel package 0.1.1-beta.7, with the `x-lpb-media` and
  `x-lpb-translatable` marks.

## [0.0.5] — 2026-12-07

Renders scene motion v2 and follows the Laravel package 0.1.1-beta.6.

### Added

#### `@andmarruda/lpb-core`
- Scene motion v2 (ADR 17 of the Laravel package):
  - easing presets (`back-in`, `back-out`, `back-in-out`, `bounce-out`,
    `elastic-out`, `spring`) and `cubic-bezier()`;
  - `scale_x`, `scale_y` and `skew_x` keyframes, and a pivot per layer
    (`origin`);
  - loop tracks that repeat in time, and frames played at their own `fps`;
  - a fixed stage `aspect` with bands, and a `camera` with parallax by
    layer `depth`.
  - New exports: `sceneEase`, `isSceneEasing`, `sceneLoops`,
    `sceneLoopState`, `sceneCycle`, `scenePlaybackFrame`,
    `sceneCameraState`, `sceneCameraTransform`, `sceneAspect`.
- `lpb:scene-seek` accepts `hold: true`. A held scroll-driven scene does
  not scroll the window and ignores the scroll until `lpb:scene-release`
  (`SCENE_RELEASE_EVENT`).
- Stills for screenshots (ADR 20): `#lpb-still=<node id>@<progress>` in the
  page URL shows a scene at that moment, without pinning. `<html
  data-lpb-ready="1">` is set once the images on screen have decoded.
- Live player:
  - **Scenes play when they change.** Changed scenes play from 0 to 1
    (`sceneMs`) and then stay on their still frame until the finale.
    Before, they showed their first frame.
  - `finale: 'auto'` (default) zooms out over short pages and tours long
    ones. The tour (`'tour'`) is a steady scroll that plays the scenes;
    `tourSpeed` and `tourMaxMs` control it.
  - Recording mode (`record`, or `?record=1`): a 16:9 frame, no cursor or
    scrollbars, larger narration and the `.lpb-live-record` class.
  - Markers for video editing: `markers()`, `onMarker`, and Shift+M to
    download them.
  - The player's own interface: a browser bar (`address`), a focus box
    that follows the node being changed, a narration log with clock and
    counts, an empty state, and translatable `labels`.

#### `@andmarruda/lpb-react`, `-vue`, `-svelte`, `-angular`
- `<LpbLive>` (`lpb-live` in Angular) takes:
  - `address`, `agent`, `focus`, `labels`;
  - `finale` (`'auto'` by default), `sceneMs`, `tourSpeed`, `tourMaxMs`;
  - `record`;
  - a marker callback: `onMarker` in React, the `marker` event in Vue,
    `onmarker` in Svelte and the `marker` output in Angular.

#### `@andmarruda/lpb-conformance`
- Fixtures of the Laravel package 0.1.1-beta.6. Part references
  (`{"$media": id, "part": name}`) resolve in fixtures.

## [0.0.4] — 2026-12-05

Follows live sessions of the Laravel package 0.1.1-beta.5 (ADR 16).

### Added

#### `@andmarruda/lpb-core`
- Live build mode: `connectLive` (Server-Sent Events with a polling
  fallback), `timelineFromTree`, `applyLiveOp`, `playLive` and
  `LivePlayer`. The player paces operations and animates them on the real
  page: nodes enter and leave, text is typed, moves use FLIP, updates
  flash, and scenes and scrollytelling are previewed. It also shows
  narration, scales fixed frames (`16:9`, `9:16`, `1:1`), and has speed,
  pause and loop. It respects reduced motion and marks the page
  `aria-busy` while building.
- `LpbClient`: `startLive`, `sayLive` and `endLive`, and an optional
  `narration` argument on `saveTree`.
- Styles for the `.lpb-live-*` classes.

#### `@andmarruda/lpb-react`, `-vue`, `-svelte`, `-angular`
- `<LpbLive>` (`lpb-live` in Angular): follows a live session (`url`) or
  replays a finished `tree`, rendered with the package's own `LpbPage`.

## [0.0.3] — 2026-12-03

Renders the widgets of the Laravel package 0.1.1-beta.4.

### Added

#### `@andmarruda/lpb-core`
- `scene` widget (ADR 15 of the Laravel package): one animated scene per
  instance, with layers moved by keyframes on one timeline. A story is
  several scenes in a row.
  - **Triggers:** `scroll` pins the stage and follows the scroll, forwards
    and backwards; `enter` plays once when half visible; `loop` repeats
    while visible.
  - **Layers:** images, pose sequences (frames), Lottie animations and glTF
    models. Motion is in percent of the scene (`cqw`/`cqh`), so it scales
    with the screen.
  - **Still frame:** the markup is rendered at `static_at`, so pages without
    JavaScript, or with reduced motion, show a meaningful picture and the
    captions as a list.
  - **Height:** `--lpb-scene-height` (default `100vh`), set in the widget's
    styles.
- Optional runtime entry points, each an optional peer dependency loaded with
  a dynamic import only when a page shows such a layer. Until then, or if
  loading fails, the layer's poster is shown.
  - `@andmarruda/lpb-core/scene-lottie`: `lottie-web`, light build, without
    expressions.
  - `@andmarruda/lpb-core/scene-model`: `three` with `GLTFLoader`; one WebGL
    context per layer, released when the scene is far from the viewport.
- `registerSceneLayer` for other runtimes; it returns a function that
  removes the registration.
- `lpb:scene-seek` and `lpb:scene-progress` events (`SCENE_SEEK_EVENT`,
  `SCENE_PROGRESS_EVENT`).
- Exported helpers: `sceneLayerState` (the interpolation shared by renderer
  and behaviour), `sceneCss`, `sceneFrame`.
- Fixtures synced (50 widgets); scenes on the story demo page and
  end-to-end tests, including a Lottie and a glTF layer running in every
  framework.

### Changed
- Image placement CSS and the scroll listener are shared by `scrollytelling`
  and `scene`; the scrollytelling output is unchanged.

## [0.0.2] — 2026-11-20

### Added

#### `@andmarruda/lpb-core`
- `scrollytelling` widget (ADR 14 of the Laravel package): steps whose
  images replace each other while the page scrolls. Vertical mode pins the
  image (`position: sticky`) and activates the step whose text crosses the
  middle of the viewport; horizontal mode moves a pinned track sideways with
  the page's vertical scroll (scroll-driven animations where supported).
  Without JavaScript the steps are a plain list; reduced motion falls back
  to vertical.
- Per-step image placement by breakpoint (anchor, offsets, width, contain
  or cover) emitted by `treeCss`; `scrollytellingCss` and `colorValue` are
  exported for custom renderers.
- `lpb:scrolly-goto` and `lpb:scrolly-step` events
  (`SCROLLY_GOTO_EVENT`, `SCROLLY_STEP_EVENT`) to preview and follow steps.
- Theme variables `--lpb-scrolly-frame-height`, `--lpb-scrolly-step-gap`,
  `--lpb-scrolly-panel-bg` and `--lpb-scrolly-panel-width`.

## [0.0.1] "Kessel Run" — 2026-11-01

First release of the frontend packages, an open beta, published as
`@andmarruda/lpb-*`. Full description:
[docs/releases/0.0.1-kessel-run.md](docs/releases/0.0.1-kessel-run.md).

### Added

#### `@andmarruda/lpb-core`
- Canonical page tree types matching the Laravel package.
- The 48 built-in widgets written once as framework-neutral virtual nodes,
  with a shared base stylesheet themed through `--lpb-*` variables.
- Scoped CSS from node styles (`.lpb-n-{id}`, media queries per breakpoint,
  states, `$var` tokens as CSS variables).
- Shared behaviours after mount: tabs, accordion, carousel, countdown,
  counter, alert dismiss, rotating headline, share links, table of contents,
  lightbox, form submission, nav menu, video playlist, reading progress and
  off-canvas.
- `TreeStore`: insert, move, update, remove and duplicate nodes, undo/redo
  and dirty state; client-side ULIDs.
- `LpbClient`: delivery and editor API, conflict and validation errors,
  publishing, revisions, rollback, restore, preview, media upload, replace
  and delete; `readEmbeddedPayload()` for the Blade shell.

#### Renderers
- `@andmarruda/lpb-react`: `<LpbPage>`, `InertiaPage`, `usePagePayload`.
- `@andmarruda/lpb-vue`: `<LpbPage>`, `InertiaPage`, `usePagePayload`.
- `@andmarruda/lpb-svelte`: `LpbPage`, `InertiaPage`, `loadPagePayload`.
- `@andmarruda/lpb-angular`: `<lpb-page>` standalone component built with Renderer2,
  partial-compiled with ng-packagr.
- Application components for any widget name (custom widgets or overrides of
  built-in ones); server rendering in every framework.

#### Testing
- `@andmarruda/lpb-conformance`: fixtures and reference HTML; every renderer matches it
  for every widget, in the browser and on the server.
- End-to-end suite (Playwright, desktop and mobile) against a demo Laravel
  app: every widget in every framework, interactions, uploads stored in the
  database and replaced, the editor API flow and stored XSS payloads.
- GitHub Actions workflow for the packages and the end-to-end suite.

### Security
- Text escaped by every renderer; rich text through an allowlist sanitiser.
- Links and media URLs limited to http(s), mailto, tel and relative URLs
  (`//host` and `/\host` refused).
- Style selectors built only from known states and `[a-z0-9]` node ids, so
  a tree can never close the `<style>` element.
- Form CSRF tokens sent only to same-origin actions.

### Not yet included
- The visual editor UI; `TreeStore` and `LpbClient` are its building blocks.

[0.0.1]: https://github.com/andmarruda/lpb-frontend/releases/tag/v0.0.1
