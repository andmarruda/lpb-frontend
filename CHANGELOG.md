# Changelog

## 0.1.0-beta.1 "Kessel Run" (unreleased)

First open beta of the frontend packages (`@lpb` scope provisional).

- `@lpb/core`: canonical tree types, the 48 built-in widgets as
  framework-neutral virtual nodes, allowlist sanitiser, scoped CSS from node
  styles, shared behaviours (tabs, accordion, carousel, countdown, counter,
  lightbox, form, nav menu, table of contents, share), editor `TreeStore`
  with undo/redo and the `LpbClient` API client.
- `@lpb/react`, `@lpb/vue`, `@lpb/svelte`, `@lpb/angular`: `LpbPage`
  renderers with application components, server rendering and Inertia /
  view-flow / external loaders.
- `@lpb/conformance`: fixtures and reference HTML every renderer matches.
- End-to-end suite against a demo Laravel app: every widget in every
  framework, interactions, editor API flow and XSS checks, desktop and mobile.

Not yet included: the visual editor UI (the store and client it builds on
are ready).
