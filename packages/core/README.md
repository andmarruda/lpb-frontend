# @lpb/core

Framework-agnostic core of [Laravel Page Builder](https://github.com/andmarruda/lpb):
the page tree types, the 48 built-in widgets (written once as
framework-neutral virtual nodes), an allowlist HTML sanitiser, scoped CSS
from node styles, interactive behaviours, the editor `TreeStore` and the
`LpbClient` API client. The framework packages
([`@lpb/react`](https://www.npmjs.com/package/@lpb/react),
[`@lpb/vue`](https://www.npmjs.com/package/@lpb/vue),
[`@lpb/svelte`](https://www.npmjs.com/package/@lpb/svelte),
[`@lpb/angular`](https://www.npmjs.com/package/@lpb/angular)) build on it.

```bash
npm install @lpb/core
```

```ts
import '@lpb/core/styles.css';
import { LpbClient, readEmbeddedPayload, TreeStore } from '@lpb/core';

const payload = readEmbeddedPayload();            // view flow (@lpbPayload)
const page = await new LpbClient().page('home');  // headless

// Editors
const client = new LpbClient();
const store = new TreeStore((await client.getPage(id)).tree);
store.insertWidget(store.insertBlock(null, 0), 0, 'heading', { text: 'Hello' });
await client.saveTree(id, store.tree, store.version); // ConflictError / ValidationError
```

Theme the widgets through the `--lpb-*` CSS variables in `styles.css`.

MIT © Anderson Arruda
