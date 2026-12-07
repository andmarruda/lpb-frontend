import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, ElementRef, Input, PLATFORM_ID, ViewChild, ViewEncapsulation, inject, output, signal,
  type AfterViewInit, type OnChanges, type OnDestroy, type SimpleChanges, type Type,
} from '@angular/core';
import { DEFAULT_BREAKPOINTS, LivePlayer, playLive, type Block, type Breakpoints, type LiveFrame, type LiveFinale, type LiveLabels, type LiveMarker, type Media, type PagePayload, type WidgetRenderer } from '@andmarruda/lpb-core';
import { LpbPageComponent } from './lpb-page.component';

/**
 * A page built in front of the viewer (ADR 16): follows a live session
 * (`url`), or replays a finished `tree`, animating every change on the real
 * page.
 *
 *     <lpb-live [url]="viewerUrl" frame="16:9" />
 */
@Component({
  selector: 'lpb-live',
  standalone: true,
  imports: [LpbPageComponent],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #host class="lpb-live-fit">
    <div class="lpb-live" [attr.data-frame]="frame" [attr.data-narration]="narration === 'none' ? null : narration">
      <div class="lpb-live-viewport">
        <lpb-page [payload]="payload()" [components]="components" [renderers]="renderers" [resolveMedia]="resolveMedia" [apiBase]="apiBase" [breakpoints]="breakpoints" />
      </div>
      @if (narration !== 'none') {
        <aside class="lpb-live-narration" aria-live="polite"><span class="lpb-live-say"></span></aside>
      }
    </div>
  </div>`,
})
export class LpbLiveComponent implements OnChanges, AfterViewInit, OnDestroy {
  /** Signed viewer URL of a live session (from POST editor/pages/{page}/live). */
  @Input() url: string | null = null;
  /** Or a finished page to build again. */
  @Input() tree: PagePayload | null = null;
  /** Narration per root block when replaying a tree. */
  @Input() narrate?: (block: Block, index: number) => string | undefined;
  /** Fixed frames are laid out at video size and scaled to fit. */
  @Input() frame: LiveFrame = 'responsive';
  @Input() narration: 'left' | 'right' | 'none' = 'right';
  @Input() speed = 1;
  @Input() loop = false;
  @Input() paused = false;
  @Input() pollMs?: number;
  /** Address shown in a browser bar above the page; no bar when empty. */
  @Input() address?: string;
  /** Who builds the page, shown on the focus box (default "AI"). */
  @Input() agent?: string;
  /** Box that follows the node being changed. */
  @Input() focus = true;
  /** Once the session has played: 'auto', 'overview', 'tour', back to the top (true) or nothing (false). */
  @Input() finale: LiveFinale = 'auto';
  /** Texts of the player's interface, for translation. Read when the player starts. */
  @Input() labels?: LiveLabels;
  /** How long a changed scene plays, in ms at speed 1 (default 3000). */
  @Input() sceneMs?: number;
  /** Tour finale speed in pixels per second (default 700). */
  @Input() tourSpeed?: number;
  /** Longest tour finale in ms (default 60000). */
  @Input() tourMaxMs?: number;
  /** Recording mode; default: `?record=1` in the page URL. */
  @Input() record?: boolean;
  @Input() components: Record<string, Type<unknown>> = {};
  @Input() renderers?: Record<string, WidgetRenderer>;
  @Input() resolveMedia?: (id: string | number) => Media | null;
  @Input() apiBase?: string;
  @Input() breakpoints: Breakpoints = DEFAULT_BREAKPOINTS;

  readonly end = output<void>();
  readonly pageTitle = output<string>();
  /** Each operation's marker as it ends playing, for video editing. */
  readonly marker = output<LiveMarker>();

  @ViewChild('host', { static: true }) private host!: ElementRef<HTMLElement>;
  protected readonly payload = signal<PagePayload | null>(null);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private player: LivePlayer | null = null;
  private disconnect = () => {};
  private ready = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.ready) return;
    if (changes['url'] || changes['tree'] || changes['pollMs']) return this.connect();
    if (changes['speed']) this.player?.setSpeed(this.speed);
    if (changes['loop']) this.player?.setLoop(this.loop);
    if (changes['paused']) this.paused ? this.player?.pause() : this.player?.play();
    if (changes['frame']) setTimeout(() => this.player?.fit());
  }

  ngAfterViewInit(): void {
    this.ready = true;
    this.connect();
  }

  ngOnDestroy(): void {
    this.stop();
  }

  private connect(): void {
    this.stop();
    if (!this.browser) return;
    const player = new LivePlayer(this.host.nativeElement, {
      onTree: (tree) => this.payload.set(tree),
      onEnd: () => this.end.emit(),
      onTitle: (title) => this.pageTitle.emit(title),
      speed: this.speed,
      loop: this.loop,
      address: this.address,
      agent: this.agent,
      focus: this.focus,
      finale: this.finale,
      labels: this.labels,
      sceneMs: this.sceneMs,
      tourSpeed: this.tourSpeed,
      tourMaxMs: this.tourMaxMs,
      record: this.record,
      onMarker: (marker) => this.marker.emit(marker),
    });
    if (this.paused) player.pause();
    this.player = player;
    this.disconnect = playLive(player, { url: this.url, tree: this.tree, narrate: this.narrate, pollMs: this.pollMs });
  }

  private stop(): void {
    this.disconnect();
    this.disconnect = () => {};
    this.player?.destroy();
    this.player = null;
  }
}
