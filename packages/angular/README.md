# @lpb/angular

Angular renderer of Laravel Page Builder pages — part of
[Laravel Page Builder](https://github.com/andmarruda/lpb). Renders the 48
built-in widgets through [`@lpb/core`](https://www.npmjs.com/package/@lpb/core)
and your own components for any widget name, with the page's scoped styles
and interactive behaviours.

```bash
npm install @lpb/core @lpb/angular @angular/core @angular/common
```

```ts
import { Component } from "@angular/core";
import { LpbPageComponent, readEmbeddedPayload } from "@lpb/angular";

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

Add `@lpb/core/styles.css` to the application styles. Works with Angular
server rendering (Renderer2); for external frontends fetch with `LpbClient`.

Components receive the widget's `config` and `instance`; a component with
the name of a built-in widget replaces it.

MIT © Anderson Arruda
