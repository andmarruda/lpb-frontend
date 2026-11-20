# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [Semantic Versioning](https://semver.org/).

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
