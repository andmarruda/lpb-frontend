import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, ElementRef, EnvironmentInjector, Input, PLATFORM_ID, Renderer2, ViewEncapsulation,
  createComponent, inject, type AfterViewInit, type ComponentRef, type OnChanges, type OnDestroy, type Type, ApplicationRef,
} from '@angular/core';
import { DEFAULT_BREAKPOINTS, enhance, renderBlocks, treeCss, type Breakpoints, type Media, type PagePayload, type WidgetRenderer } from '@andmarruda/lpb-core';
import { buildNodes } from './dom';

/**
 * Renders a page payload: blocks, built-in widgets (from @andmarruda/lpb-core) and the
 * application's widget components (inputs: config, instance), with the
 * page's scoped CSS.
 *
 *     <lpb-page [payload]="page" [components]="{ hero: HeroComponent }" />
 */
@Component({
  selector: 'lpb-page',
  standalone: true,
  template: '',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LpbPageComponent implements OnChanges, AfterViewInit, OnDestroy {
  @Input() payload: Pick<PagePayload, 'blocks' | 'locale' | 'dir'> | null | undefined = null;
  /** Angular components by widget name: custom widgets or overrides of built-in ones. */
  @Input() components: Record<string, Type<unknown>> = {};
  @Input() renderers?: Record<string, WidgetRenderer>;
  @Input() resolveMedia?: (id: string | number) => Media | null;
  @Input() apiBase?: string;
  @Input() breakpoints: Breakpoints = DEFAULT_BREAKPOINTS;
  /** Skip the interactive behaviours (e.g. inside an editor canvas). */
  @Input() static = false;

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);
  private readonly injector = inject(EnvironmentInjector);
  private readonly appRef = inject(ApplicationRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private widgets: ComponentRef<unknown>[] = [];
  private cleanup: () => void = () => {};
  private viewReady = false;

  ngOnChanges(): void {
    this.render();
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.enhance();
  }

  ngOnDestroy(): void {
    this.clear();
  }

  private render(): void {
    this.clear();
    const element = this.host.nativeElement;
    if (!this.payload) return;

    const blocks = this.payload.blocks ?? [];
    const css = treeCss(blocks, this.breakpoints);
    if (css) {
      const style = this.renderer.createElement('style');
      this.renderer.setAttribute(style, 'data-lpb-styles', '');
      this.renderer.appendChild(style, this.renderer.createText(css));
      this.renderer.appendChild(element, style);
    }

    const page = this.renderer.createElement('div');
    this.renderer.setAttribute(page, 'class', 'lpb-page');
    if (this.payload.locale) this.renderer.setAttribute(page, 'lang', this.payload.locale);
    if (this.payload.dir) this.renderer.setAttribute(page, 'dir', this.payload.dir);
    const nodes = renderBlocks(blocks, { components: Object.keys(this.components), renderers: this.renderers, resolveMedia: this.resolveMedia, apiBase: this.apiBase, locale: this.payload.locale });
    buildNodes(this.renderer, page, nodes, (slot, slotHost) => {
      const type = this.components[slot.instance.widget];
      if (!type) return;
      const ref = createComponent(type, { environmentInjector: this.injector });
      ref.setInput('config', slot.instance.config);
      ref.setInput('instance', slot.instance);
      this.appRef.attachView(ref.hostView);
      ref.changeDetectorRef.detectChanges();
      this.renderer.appendChild(slotHost, ref.location.nativeElement);
      this.widgets.push(ref);
    });
    this.renderer.appendChild(element, page);
    if (this.viewReady) this.enhance();
  }

  private enhance(): void {
    this.cleanup();
    this.cleanup = this.browser && !this.static ? enhance(this.host.nativeElement.querySelector('.lpb-page')) : () => {};
  }

  private clear(): void {
    this.cleanup();
    this.cleanup = () => {};
    this.widgets.splice(0).forEach((ref) => { this.appRef.detachView(ref.hostView); ref.destroy(); });
    const element = this.host.nativeElement;
    while (element.firstChild) this.renderer.removeChild(element, element.firstChild);
  }
}
