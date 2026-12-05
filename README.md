# Laravel Page Builder — frontend packages

Renderers for pages built with [Laravel Page Builder](../lpb): Laravel
validates, stores and serves the page tree; these packages mount and render
it in React, Vue, Svelte or Angular.

| Package | Contents |
|---|---|
| `@andmarruda/lpb-core` | Canonical tree types, the built-in widget library (written once as virtual nodes), sanitiser, styles → CSS, shared interactive behaviours, editor tree store with undo/redo, API client |
| `@andmarruda/lpb-react` | `<LpbPage>` for React |
| `@andmarruda/lpb-vue` | `<LpbPage>` for Vue 3 |
| `@andmarruda/lpb-svelte` | `<LpbPage>` for Svelte 5 |
| `@andmarruda/lpb-angular` | `<lpb-page>` for Angular |
| `@andmarruda/lpb-conformance` | Fixtures and reference HTML every renderer must match |

The packages are published on npm as `@andmarruda/lpb-*`.

## How rendering works

1. `@andmarruda/lpb-core` turns the payload into a tree of framework-neutral virtual
   nodes (`renderPage`). Every built-in widget is a function from its config
   to virtual nodes, so all frameworks render the same HTML.
2. Each framework package renders those nodes with its own primitives and
   lets the application register **its own components** for any widget
   (custom widgets, or overrides of built-in ones).
3. After mounting, `enhance(root)` adds the interactive parts (tabs,
   carousels, countdowns, counters, lightbox, forms, menus…) in plain DOM
   code shared by every framework. Widgets render meaningful HTML without it,
   so server rendering works everywhere.
4. Node styles from the editor become scoped CSS (`.lpb-n-{id}`, media
   queries per breakpoint, states, `$var` tokens as CSS variables). Import
   `@andmarruda/lpb-core/styles.css` for the widget base styles and theme it through the
   `--lpb-*` variables.

## Built-in widgets

heading, text, image, button, divider, spacer, icon, video, audio, html,
map, alert, star-rating, counter, progress-bar, icon-box, image-box,
icon-list, testimonial, tabs, accordion (toggle), social-icons, gallery,
image-carousel, anchor, call-to-action, price-table, price-list, flip-box,
countdown, animated-headline, blockquote, share-buttons, nav-menu, slides,
testimonial-carousel (reviews), table-of-contents, form, code-highlight,
hotspot, toggle, text-path, video-playlist, media-carousel, progress-tracker,
search-form, author-box, off-canvas, scrollytelling and scene (animated
scenes). Their schemas live in the Laravel package; `fixtures/widgets.json`
is its export (`php artisan lpb:widgets:schema`) and
`fixtures/widgets.d.ts` the generated config types (`php artisan lpb:types`).

## Development

```bash
npm install
npm run build
npm test
node scripts/sync-fixtures.mjs   # after updating fixtures/widgets.json
```

## Publishing

All packages share one version. `scripts/publish.sh --dry-run` builds,
tests and shows what each package would publish; `scripts/publish.sh`
publishes them to npm in dependency order (needs `npm login` with access to
the `@andmarruda` scope). `@andmarruda/lpb-angular` is published from its ng-packagr output,
`packages/angular/dist`.

## Usage

```bash
npm install @andmarruda/lpb-core @andmarruda/lpb-react     # or @andmarruda/lpb-vue, @andmarruda/lpb-svelte, @andmarruda/lpb-angular
```

```tsx
import '@andmarruda/lpb-core/styles.css';
import { readEmbeddedPayload } from '@andmarruda/lpb-core';
import { LpbPage } from '@andmarruda/lpb-react';

// View flow: the Blade shell embeds the payload with @lpbPayload
createRoot(document.getElementById('lpb-app')!).render(
  <LpbPage payload={readEmbeddedPayload()} components={{ hero: MyHero }} />,
);
```

- **Inertia**: point `laravel-page-builder.inertia.component` at a page that
  renders `InertiaPage` (React, Vue, Svelte).
- **External frontends** (Next, Nuxt, SvelteKit, Angular SSR): fetch with
  `new LpbClient({ baseUrl }).page(slug)` and revalidate on the package's
  signed webhooks.
- **Custom widgets**: define them in Laravel (`php artisan lpb:make-widget`)
  and pass a component for their name; components receive `config` and
  `instance`. A component with the name of a built-in widget replaces it.
- **Live build mode**: start a session with `client.startLive(pageId)` (or
  `POST editor/pages/{page}/live`) and give viewers its `url`:
  `<LpbLive url={url} frame="16:9" />`. Each save of the page then appears
  as it happens, with the agent's narration (`saveTree(..., narration)`).
  `<LpbLive tree={payload} loop />` builds a finished page again, as an
  advertisement. Props: `frame` (`responsive`, `16:9`, `9:16`, `1:1`),
  `narration` (`right`, `left`, `none`), `speed` (0.5 to 4), `loop`,
  `paused`, plus the `LpbPage` props.
- **Editors**: `TreeStore` (commands, undo/redo, dirty state) and
  `LpbClient` (save with conflict and validation errors, publish, revisions,
  rollback, restore, preview) are the building blocks; `<LpbPage static>`
  renders the canvas without behaviours.

## Security

- Text is escaped by every renderer; rich text goes through an allowlist
  sanitiser (tags, attributes and URL schemes) on the server and in the
  browser; links and media URLs must use http(s), mailto, tel or relative
  URLs.
- The `html` widget renders raw HTML by design: give it only to trusted
  editors (or replace it with a component of your own).
- Style values cannot escape their declaration; Laravel validates them
  before they are stored.
- The end-to-end suite stores script payloads in every text field and checks
  that no renderer runs them.

## End-to-end tests

`e2e/run.sh` builds one bundle per framework, builds a demo Laravel
application (Docker) from the sibling `lpb` repository with seeded pages
(a landing page and a page with every widget), and runs Playwright against
it: every widget in every framework, the interactive behaviours, the
delivery and editor APIs (save, conflict, validation, publish, preview,
rollback) and the XSS checks.

```bash
npx playwright install chromium
LPB_PATH=../lpb e2e/run.sh
```
