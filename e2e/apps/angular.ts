import '@angular/compiler';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { readEmbeddedPayload } from '@andmarruda/lpb-core';
import '@andmarruda/lpb-core/scene-lottie';
import '@andmarruda/lpb-core/scene-model';
import { LpbPageComponent } from '@andmarruda/lpb-angular';

@Component({
  selector: 'lpb-demo',
  standalone: true,
  imports: [LpbPageComponent],
  template: '<lpb-page [payload]="payload" />',
})
class DemoComponent {
  payload = readEmbeddedPayload();
}

const host = document.createElement('lpb-demo');
document.getElementById('lpb-app')!.appendChild(host);
bootstrapApplication(DemoComponent, { providers: [provideZonelessChangeDetection()] }).then(() => {
  document.body.dataset.mounted = 'angular';
});
