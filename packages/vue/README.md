# @lpb/vue

Vue 3 renderer of Laravel Page Builder pages — part of
[Laravel Page Builder](https://github.com/andmarruda/lpb). Renders the 48
built-in widgets through [`@lpb/core`](https://www.npmjs.com/package/@lpb/core)
and your own components for any widget name, with the page's scoped styles
and interactive behaviours.

```bash
npm install @lpb/core @lpb/vue vue
```

```ts
import "@lpb/core/styles.css";
import { createApp, h } from "vue";
import { readEmbeddedPayload } from "@lpb/core";
import { LpbPage } from "@lpb/vue";

createApp({ render: () => h(LpbPage, { payload: readEmbeddedPayload(), components: { hero: MyHero } }) })
  .mount("#lpb-app");
```

With Inertia, render `InertiaPage` from the configured page component. For
external frontends (e.g. Nuxt) use `usePagePayload({ slug })`.

Components receive the widget's `config` and `instance`; a component with
the name of a built-in widget replaces it.

MIT © Anderson Arruda
