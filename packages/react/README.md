# @lpb/react

React renderer of Laravel Page Builder pages — part of
[Laravel Page Builder](https://github.com/andmarruda/lpb). Renders the 48
built-in widgets through [`@lpb/core`](https://www.npmjs.com/package/@lpb/core)
and your own components for any widget name, with the page's scoped styles
and interactive behaviours.

```bash
npm install @lpb/core @lpb/react react react-dom
```

```tsx
import "@lpb/core/styles.css";
import { readEmbeddedPayload } from "@lpb/core";
import { LpbPage } from "@lpb/react";

createRoot(document.getElementById("lpb-app")!).render(
  <LpbPage payload={readEmbeddedPayload()} components={{ hero: MyHero }} />,
);
```

With Inertia, render `InertiaPage` from the page component configured in
`laravel-page-builder.inertia.component` (default `Lpb/Page`). For external
frontends use `usePagePayload({ slug })`.

Components receive the widget's `config` and `instance`; a component with
the name of a built-in widget replaces it.

MIT © Anderson Arruda
