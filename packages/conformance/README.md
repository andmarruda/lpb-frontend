# @andmarruda/lpb-conformance

Fixtures and reference HTML that every
[Laravel Page Builder](https://github.com/andmarruda/lpb) renderer must
match: one payload per built-in widget, a full page fixture, the reference
rendering from `@andmarruda/lpb-core` and an HTML normaliser. Use it to test your own
renderer or widget components.

```ts
import { expectedHtml, normalizeHtml, widgetFixtures } from '@andmarruda/lpb-conformance';

for (const { name, payload } of widgetFixtures) {
  expect(normalizeHtml(renderWithMyFramework(payload))).toBe(normalizeHtml(expectedHtml(payload)));
}
```

`normalizeHtml` needs a DOM (browser or jsdom).

MIT © Anderson Arruda
