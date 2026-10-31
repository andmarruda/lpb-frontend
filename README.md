# Laravel Page Builder — frontend packages

Renderers for pages built with [Laravel Page Builder](../lpb): Laravel
validates, stores and serves the page tree; these packages mount and render
it in React, Vue, Svelte or Angular.

| Package | Contents |
|---|---|
| `@lpb/core` | Canonical tree types, the built-in widget library (written once as virtual nodes), sanitiser, styles → CSS, shared interactive behaviours, editor tree store with undo/redo, API client |
| `@lpb/react` | `<LpbPage>` for React |
| `@lpb/vue` | `<LpbPage>` for Vue 3 |
| `@lpb/svelte` | `<LpbPage>` for Svelte 5 |
| `@lpb/angular` | `<lpb-page>` for Angular |
| `@lpb/conformance` | Fixtures and reference HTML every renderer must match |

The `@lpb` npm scope is provisional.

## How rendering works

1. `@lpb/core` turns the payload into a tree of framework-neutral virtual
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
   `@lpb/core/styles.css` for the widget base styles and theme it through the
   `--lpb-*` variables.

## Built-in widgets

heading, text, image, button, divider, spacer, icon, video, audio, html,
map, alert, star-rating, counter, progress-bar, icon-box, image-box,
icon-list, testimonial, tabs, accordion (toggle), social-icons, gallery,
image-carousel, anchor, call-to-action, price-table, price-list, flip-box,
countdown, animated-headline, blockquote, share-buttons, nav-menu, slides,
testimonial-carousel (reviews), table-of-contents, form, code-highlight and
hotspot. Their schemas live in the Laravel package; `fixtures/widgets.json`
is its export (`php artisan lpb:widgets:schema`) and
`fixtures/widgets.d.ts` the generated config types (`php artisan lpb:types`).

## Development

```bash
npm install
npm run build
npm test
node scripts/sync-fixtures.mjs   # after updating fixtures/widgets.json
```
