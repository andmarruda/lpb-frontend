# @andmarruda/lpb-react

React renderer of Laravel Page Builder pages — part of
[Laravel Page Builder](https://github.com/andmarruda/lpb). Renders the 50
built-in widgets through [`@andmarruda/lpb-core`](https://www.npmjs.com/package/@andmarruda/lpb-core)
and your own components for any widget name, with the page's scoped styles
and interactive behaviours.

```bash
npm install @andmarruda/lpb-core @andmarruda/lpb-react react react-dom
```

```tsx
import "@andmarruda/lpb-core/styles.css";
import { readEmbeddedPayload } from "@andmarruda/lpb-core";
import { LpbPage } from "@andmarruda/lpb-react";

createRoot(document.getElementById("lpb-app")!).render(
  <LpbPage payload={readEmbeddedPayload()} components={{ hero: MyHero }} />,
);
```

With Inertia, render `InertiaPage` from the page component configured in
`laravel-page-builder.inertia.component` (default `Lpb/Page`). For external
frontends use `usePagePayload({ slug })`.

Components receive the widget's `config` and `instance`; a component with
the name of a built-in widget replaces it.

Live build mode: `LpbLive` shows a page being built in real time from a
live session's signed viewer URL, or builds a finished page again
(replay).

```tsx
<LpbLive url={viewerUrl} frame="16:9" narration="right" />
<LpbLive tree={payload} loop speed={1.5} />
```

## Server rendering

`prerender` renders `<LpbPage>` with `react-dom/server`, your widget
components included. It lives in a separate entry so client bundles do not
carry the server renderer. `mountPage` hydrates the element when it holds
prerendered markup and renders it otherwise; pass the same props.

```tsx
// Node render endpoint
import { prerender } from "@andmarruda/lpb-react/server";
const html = prerender(payload, { components });

// Browser
import { mountPage } from "@andmarruda/lpb-react";
mountPage(document.getElementById("lpb-app")!, { payload: readEmbeddedPayload(), components });
```

MIT © Anderson Arruda
