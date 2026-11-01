# @lpb/svelte

Svelte 5 renderer of Laravel Page Builder pages — part of
[Laravel Page Builder](https://github.com/andmarruda/lpb). Renders the 48
built-in widgets through [`@lpb/core`](https://www.npmjs.com/package/@lpb/core)
and your own components for any widget name, with the page's scoped styles
and interactive behaviours.

```bash
npm install @lpb/core @lpb/svelte svelte
```

```ts
import "@lpb/core/styles.css";
import { mount } from "svelte";
import { readEmbeddedPayload } from "@lpb/core";
import { LpbPage } from "@lpb/svelte";

mount(LpbPage, { target: document.getElementById("lpb-app")!, props: { payload: readEmbeddedPayload(), components: { hero: MyHero } } });
```

In SvelteKit, load with `loadPagePayload({ slug, fetch })` and render
`<LpbPage payload={data.page} />`. With Inertia, use `InertiaPage`.

Components receive the widget's `config` and `instance`; a component with
the name of a built-in widget replaces it.

MIT © Anderson Arruda
