# @andmarruda/lpb-angular

Angular renderer of Laravel Page Builder pages — part of
[Laravel Page Builder](https://github.com/andmarruda/lpb). Renders the 50
built-in widgets through [`@andmarruda/lpb-core`](https://www.npmjs.com/package/@andmarruda/lpb-core)
and your own components for any widget name, with the page's scoped styles
and interactive behaviours.

```bash
npm install @andmarruda/lpb-core @andmarruda/lpb-angular @angular/core @angular/common
```

```ts
import { Component } from "@angular/core";
import { LpbPageComponent, readEmbeddedPayload } from "@andmarruda/lpb-angular";

@Component({
  selector: "app-page",
  standalone: true,
  imports: [LpbPageComponent],
  template: `<lpb-page [payload]="payload" [components]="{ hero: HeroComponent }" />`,
})
export class PageComponent {
  payload = readEmbeddedPayload();
}
```

Add `@andmarruda/lpb-core/styles.css` to the application styles. Works with Angular
server rendering (Renderer2); for external frontends fetch with `LpbClient`.

Components receive the widget's `config` and `instance`; a component with
the name of a built-in widget replaces it.

Live build mode: `LpbLive` shows a page being built in real time from a
live session's signed viewer URL, or builds a finished page again
(replay).

```html
<lpb-live [url]="viewerUrl" frame="16:9" narration="right" />
<lpb-live [tree]="payload" [loop]="true" [speed]="1.5" />
```

## Server rendering

`prerender` is the core's DOM-free renderer, re-exported. Angular widget
components are not rendered on the server: they become empty placeholders.
`<lpb-page>` builds the page again on the client and replaces the
prerendered markup; it does not hydrate it.

MIT © Anderson Arruda
