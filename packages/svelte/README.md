# @andmarruda/lpb-svelte

Svelte 5 renderer of Laravel Page Builder pages — part of
[Laravel Page Builder](https://github.com/andmarruda/lpb). Renders the 50
built-in widgets through [`@andmarruda/lpb-core`](https://www.npmjs.com/package/@andmarruda/lpb-core)
and your own components for any widget name, with the page's scoped styles
and interactive behaviours.

```bash
npm install @andmarruda/lpb-core @andmarruda/lpb-svelte svelte
```

```ts
import "@andmarruda/lpb-core/styles.css";
import { mount } from "svelte";
import { readEmbeddedPayload } from "@andmarruda/lpb-core";
import { LpbPage } from "@andmarruda/lpb-svelte";

mount(LpbPage, { target: document.getElementById("lpb-app")!, props: { payload: readEmbeddedPayload(), components: { hero: MyHero } } });
```

In SvelteKit, load with `loadPagePayload({ slug, fetch })` and render
`<LpbPage payload={data.page} />`. With Inertia, use `InertiaPage`.

Components receive the widget's `config` and `instance`; a component with
the name of a built-in widget replaces it.

Live build mode: `LpbLive` shows a page being built in real time from a
live session's signed viewer URL, or builds a finished page again
(replay).

```svelte
<LpbLive url={viewerUrl} frame="16:9" narration="right" />
<LpbLive tree={payload} loop speed={1.5} />
```

## Server rendering

`prerender` renders `LpbPage` with `svelte/server`. Import it from server
code, where `.svelte` files are compiled for the server (SvelteKit, Vite
SSR). `mountPage` hydrates the element when it holds prerendered markup and
mounts otherwise; pass the same props.

```ts
// Server
import { prerender } from "@andmarruda/lpb-svelte/server";
const html = prerender(payload, { components });

// Browser
import { mountPage } from "@andmarruda/lpb-svelte";
mountPage(document.getElementById("lpb-app")!, { payload: readEmbeddedPayload(), components });
```

MIT © Anderson Arruda
