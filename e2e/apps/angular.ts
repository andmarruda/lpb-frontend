import '@angular/compiler';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { readEmbeddedPayload } from '@andmarruda/lpb-core';
import '@andmarruda/lpb-core/scene-lottie';
import '@andmarruda/lpb-core/scene-model';
import { LpbLiveComponent, LpbPageComponent } from '@andmarruda/lpb-angular';

@Component({
  selector: 'lpb-demo',
  standalone: true,
  imports: [LpbPageComponent, LpbLiveComponent],
  // ?live={viewer url} follows a live session instead (ADR 16)
  template: '@if (live) { <lpb-live [url]="live" frame="16:9" /> } @else { <lpb-page [payload]="payload" /> }',
})
class DemoComponent {
  live = new URLSearchParams(location.search).get('live');
  payload = readEmbeddedPayload();
}

const host = document.createElement('lpb-demo');
document.getElementById('lpb-app')!.appendChild(host);
bootstrapApplication(DemoComponent, { providers: [provideZonelessChangeDetection()] }).then(() => {
  document.body.dataset.mounted = 'angular';
});
