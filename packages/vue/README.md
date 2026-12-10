# @andmarruda/lpb-vue

Vue 3 renderer of Laravel Page Builder pages — part of
[Laravel Page Builder](https://github.com/andmarruda/lpb). Renders the 50
built-in widgets through [`@andmarruda/lpb-core`](https://www.npmjs.com/package/@andmarruda/lpb-core)
and your own components for any widget name, with the page's scoped styles
and interactive behaviours.

```bash
npm install @andmarruda/lpb-core @andmarruda/lpb-vue vue
```

```ts
import "@andmarruda/lpb-core/styles.css";
import { createApp, h } from "vue";
import { readEmbeddedPayload } from "@andmarruda/lpb-core";
import { LpbPage } from "@andmarruda/lpb-vue";

createApp({ render: () => h(LpbPage, { payload: readEmbeddedPayload(), components: { hero: MyHero } }) })
  .mount("#lpb-app");
```

With Inertia, render `InertiaPage` from the configured page component. For
external frontends (e.g. Nuxt) use `usePagePayload({ slug })`.

Components receive the widget's `config` and `instance`; a component with
the name of a built-in widget replaces it.

Live build mode: `LpbLive` shows a page being built in real time from a
live session's signed viewer URL, or builds a finished page again
(replay).

```vue
<LpbLive :url="viewerUrl" frame="16:9" narration="right" />
<LpbLive :tree="payload" loop :speed="1.5" />
```

## Server rendering

`prerender` renders `LpbPage` with `vue/server-renderer` and is
asynchronous (`Promise<string>`), as Vue's renderer is. `mountPage` uses
`createSSRApp` and hydrates when the element holds prerendered markup, and
`createApp` otherwise; pass the same props.

```ts
// Node render endpoint
import { prerender } from "@andmarruda/lpb-vue/server";
const html = await prerender(payload, { components });

// Browser
import { mountPage } from "@andmarruda/lpb-vue";
mountPage(document.getElementById("lpb-app")!, { payload: readEmbeddedPayload(), components });
```

MIT © Anderson Arruda
