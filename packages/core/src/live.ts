/**
 * Live build mode (ADR 16): a page built in front of the viewer, from a live
 * session streamed by the server or from a replay of any finished tree.
 *
 * - `connectLive(url, handlers)` follows a session: Server-Sent Events, with
 *   short polling when EventSource is missing or streams fail twice.
 * - `timelineFromTree(tree)` turns a finished page into the operations that
 *   build it, for replays without a recording.
 * - `applyLiveOp(payload, op)` gives the payload after one operation.
 * - `LivePlayer` paces the operations and animates each change on the page
 *   the framework renders (see the `<LpbLive>` components).
 */
import { nodeClass } from './styles.js';
import { SCENE_RELEASE_EVENT, SCENE_SEEK_EVENT } from './scene-behavior.js';
import { sceneProgress } from './widgets/scene.js';
import { SCROLLY_GOTO_EVENT } from './behaviors.js';
import type { Block, PagePayload, StyleVariant, WidgetInstance } from './types.js';

export type LiveOpKind = 'block' | 'widget';

/** One change of a live session, as the server sends it. */
export interface LiveOp {
  seq: number;
  op: 'insert' | 'update' | 'move' | 'remove' | 'page' | 'narrate';
  kind?: LiveOpKind;
  id?: string;
  /** Parent block (null for root blocks) of an insert or move. */
  parent?: string | null;
  /** Previous sibling (null for the first) of an insert or move. */
  after?: string | null;
  /** insert: the node without children. update: its new content. */
  node?: Record<string, unknown>;
  title?: string | null;
  narration?: string;
  at?: string;
}

// ---------------------------------------------------------------------------
// Applying operations

type Located = { list: Array<Block | WidgetInstance>; index: number };

function locate(blocks: Block[], id: string): Located | null {
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.id === id) return { list: blocks, index: i };
    const widget = block.widgets.findIndex((item) => item.id === id);
    if (widget >= 0) return { list: block.widgets, index: widget };
    const found = locate(block.children, id);
    if (found) return found;
  }
  return null;
}

function findBlock(blocks: Block[], id: string): Block | null {
  const found = locate(blocks, id);
  return found ? (found.list[found.index] as Block) : null;
}

/**
 * The payload after one operation; the input is not changed. Operations on
 * nodes the payload does not have (e.g. left out by the server) are ignored.
 */
export function applyLiveOp<T extends Pick<PagePayload, 'blocks'> & { page?: PagePayload['page'] }>(payload: T, op: LiveOp): T {
  if (op.op === 'narrate') return payload;
  const next = structuredClone(payload) as T;
  next.blocks ??= [];
  if (op.op === 'page') {
    if (next.page) next.page.title = op.title ?? '';
    return next;
  }
  if (!op.id) return payload;

  const place = (node: Block | WidgetInstance): T => {
    const parent = op.parent == null ? null : findBlock(next.blocks, op.parent);
    if (!parent && (op.parent != null || op.kind === 'widget')) return payload;
    const list: Array<Block | WidgetInstance> = op.kind === 'widget' ? parent!.widgets : parent ? parent.children : next.blocks;
    // Right after the previous sibling; at the end if that sibling is unknown
    const sibling = op.after == null ? -1 : list.findIndex((item) => item.id === op.after);
    list.splice(op.after == null ? 0 : sibling < 0 ? list.length : sibling + 1, 0, node);
    return next;
  };

  switch (op.op) {
    case 'insert': {
      if (!op.node || locate(next.blocks, op.id)) return payload;
      const node = op.kind === 'block'
        ? ({ id: op.id, type: (op.node.type as Block['type']) ?? 'flex', styles: (op.node.styles as StyleVariant[]) ?? [], widgets: [], children: [] } satisfies Block)
        : ({ ...(op.node as unknown as WidgetInstance), id: op.id });
      return place(node);
    }
    case 'move': {
      const found = locate(next.blocks, op.id);
      if (!found) return payload;
      const [node] = found.list.splice(found.index, 1);
      return place(node);
    }
    case 'update': {
      const found = locate(next.blocks, op.id);
      if (!found || !op.node) return payload;
      Object.assign(found.list[found.index], op.node);
      return next;
    }
    case 'remove': {
      const found = locate(next.blocks, op.id);
      if (!found) return payload;
      found.list.splice(found.index, 1);
      return next;
    }
  }
  return payload;
}

/**
 * The operations that build a finished page from nothing, in reading order.
 *
 * @param narration Optional narration per root block, by index
 */
export function timelineFromTree<T extends Pick<PagePayload, 'blocks'>>(tree: T, narration: (block: Block, index: number) => string | undefined = () => undefined): { start: T; ops: LiveOp[] } {
  const ops: LiveOp[] = [];
  const add = (op: Omit<LiveOp, 'seq'>) => ops.push({ seq: ops.length + 1, ...op });
  const walk = (blocks: Block[], parent: string | null, root: boolean) => {
    let after: string | null = null;
    blocks.forEach((block, index) => {
      const text = root ? narration(block, index) : undefined;
      add({ op: 'insert', kind: 'block', id: block.id, parent, after, node: { type: block.type, styles: block.styles }, ...(text ? { narration: text } : {}) });
      let previous: string | null = null;
      for (const widget of block.widgets ?? []) {
        add({ op: 'insert', kind: 'widget', id: widget.id, parent: block.id, after: previous, node: { ...widget } as Record<string, unknown> });
        previous = widget.id;
      }
      walk(block.children ?? [], block.id, false);
      after = block.id;
    });
  };
  walk(tree.blocks ?? [], null, true);
  return { start: { ...tree, blocks: [] }, ops };
}

// ---------------------------------------------------------------------------
// Transport

export interface LiveHandlers {
  /** The starting payload; sent once, when reading from the start. */
  onStart(tree: PagePayload): void;
  onOps(ops: LiveOp[]): void;
  /** The session ended and every operation was delivered. */
  onEnd(): void;
  onError?(error: unknown): void;
}

export interface ConnectOptions {
  /** Polling interval in ms (default 2000). */
  pollMs?: number;
  /** Force polling, e.g. behind a proxy known to buffer streams. */
  polling?: boolean;
  fetch?: typeof fetch;
}

interface ReadResponse {
  tree: PagePayload | null;
  ops: LiveOp[];
  next: number;
  ended: boolean;
}

/**
 * Follow a live session through its signed viewer URL.
 *
 * @returns A function that disconnects
 */
export function connectLive(url: string, handlers: LiveHandlers, options: ConnectOptions = {}): () => void {
  let closed = false;
  let next = 0;
  let started = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let source: EventSource | null = null;

  const start = (tree: PagePayload | null) => {
    if (tree && !started) {
      started = true;
      handlers.onStart(tree);
    }
  };
  const deliver = (ops: LiveOp[]) => {
    const fresh = ops.filter((op) => op.seq > next);
    if (fresh.length) {
      next = fresh[fresh.length - 1].seq;
      handlers.onOps(fresh);
    }
  };
  const finish = () => {
    close();
    handlers.onEnd();
  };

  const poll = async () => {
    if (closed) return;
    try {
      const target = new URL(url, typeof location !== 'undefined' ? location.href : undefined);
      target.searchParams.set('after', String(next));
      const response = await (options.fetch ?? fetch)(target.toString(), { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Live session: HTTP ${response.status}`);
      const read = (await response.json()) as ReadResponse;
      if (closed) return;
      start(read.tree);
      deliver(read.ops);
      next = Math.max(next, read.next);
      if (read.ended) return finish();
    } catch (error) {
      handlers.onError?.(error);
    }
    timer = setTimeout(poll, options.pollMs ?? 2000);
  };

  const stream = () => {
    // Two streams in a row without a message: a proxy buffers or cuts them
    let failures = 0;
    let heard = false;
    source = new EventSource(url);
    const listen = (name: string, handle: (data: any, event: MessageEvent) => void) =>
      source!.addEventListener(name, (event) => {
        heard = true;
        failures = 0;
        handle(JSON.parse((event as MessageEvent).data || '{}'), event as MessageEvent);
      });
    listen('ping', () => undefined);
    listen('start', (data) => start(data.tree));
    listen('op', (data) => deliver([data as LiveOp]));
    listen('end', () => finish());
    source.addEventListener('open', () => {
      heard = false;
    });
    source.addEventListener('error', () => {
      if (closed) return;
      failures = heard ? 0 : failures + 1;
      heard = false;
      if (failures >= 2) {
        source?.close();
        source = null;
        void poll();
      }
    });
  };

  const close = () => {
    closed = true;
    source?.close();
    clearTimeout(timer);
  };

  if (!options.polling && typeof EventSource !== 'undefined') stream();
  else void poll();
  return close;
}

// ---------------------------------------------------------------------------
// Player

export type LiveFrame = 'responsive' | '16:9' | '9:16' | '1:1';

/** Pixel size the page is laid out at for each fixed frame, scaled to fit. */
export const LIVE_FRAMES: Record<Exclude<LiveFrame, 'responsive'>, [number, number]> = {
  '16:9': [1280, 720],
  '9:16': [720, 1280],
  '1:1': [1080, 1080],
};

export interface LivePlayerOptions {
  /** Render this payload; the player waits for the next frames before animating. */
  onTree(payload: PagePayload): void;
  /** Called with the page title when a `page` operation plays. */
  onTitle?(title: string): void;
  /** Called when every operation of an ended session has played (before looping). */
  onEnd?(): void;
  /** 0.5 to 4 (default 1). */
  speed?: number;
  /** Replay from the start once finished (default false). */
  loop?: boolean;
  /** Default: the prefers-reduced-motion media query. */
  reducedMotion?: boolean;
  /** Shortest time an operation is on screen, in ms at speed 1 (default 450). */
  stepMs?: number;
  /** Highest speed-up while catching up with a backlog (default 4). */
  maxCatchUp?: number;
  /** Address shown in a browser bar above the page; no bar when empty. */
  address?: string;
  /** Who builds the page, shown on the focus box (default "AI"). */
  agent?: string;
  /** Box that follows the node being changed (default true). */
  focus?: boolean;
  /**
   * Once an ended session has played:
   * - 'auto' (default): 'overview' for pages up to 3 screens tall, 'tour' for longer ones;
   * - 'overview': zoom out until the whole page fits, then back;
   * - 'tour': scroll through the page at a steady speed, playing scroll-driven scenes, then back to the top;
   * - true: back to the top; false: stay.
   */
  finale?: LiveFinale;
  /** Texts of the player's own interface. */
  labels?: LiveLabels;
  /** How long a scene plays when a change touches it, in ms at speed 1 (default 3000; never under 1500). */
  sceneMs?: number;
  /** Tour finale speed in pixels per second at speed 1 (default 700). */
  tourSpeed?: number;
  /** Longest tour finale in ms; the speed rises to fit (default 60000). */
  tourMaxMs?: number;
  /**
   * Recording mode (ADR 20): 16:9 frame unless another is set, no cursor or scrollbars, larger
   * narration, and markers downloadable with Shift+M. Default: `?record=1` in the page URL.
   */
  record?: boolean;
  /** Called with each marker as its operation ends playing. */
  onMarker?(marker: LiveMarker): void;
}

export type LiveFinale = boolean | 'overview' | 'tour' | 'auto';

/** When an operation played, in ms from the first operation played (ADR 20), for video editing. */
export interface LiveMarker {
  seq: number;
  op: LiveOp['op'];
  id?: string;
  widget?: string;
  narration?: string;
  start: number;
  end: number;
}

/** Texts the player shows around the page, for translation. */
export interface LiveLabels {
  /** Heading of the narration panel (default "Building live"). */
  title?: string;
  /** Badge next to the heading while the session runs (default "LIVE"). */
  badge?: string;
  /** The badge once the session ended (default "DONE"). */
  badgeDone?: string;
  /** Shown on an empty page while waiting for the first block (default "Waiting for the first block"). */
  empty?: string;
  /** Last entry of the narration once the session ended (default "Done"). */
  done?: string;
  /** Name of a node on the focus box (default: the widget name, or "section"). */
  node?: (op: LiveOp) => string;
  /** Count shown under the narration (default "2 sections · 7 widgets"). */
  stats?: (sections: number, widgets: number) => string;
}

const DEFAULT_LABELS: Required<LiveLabels> = {
  title: 'Building live',
  badge: 'LIVE',
  badgeDone: 'DONE',
  empty: 'Waiting for the first block',
  done: 'Done',
  node: (op) => (op.kind === 'widget' ? String(op.node?.widget ?? 'widget') : 'section'),
  stats: (sections, widgets) => `${sections} ${sections === 1 ? 'section' : 'sections'} · ${widgets} ${widgets === 1 ? 'widget' : 'widgets'}`,
};

/** Widgets that enter as media (scaled) instead of sliding. */
const MEDIA_WIDGETS = new Set(['image', 'gallery', 'image-carousel', 'media-carousel', 'slides', 'video', 'map', 'scene', 'hotspot']);

function countNodes(blocks: Block[]): [number, number] {
  let widgets = 0;
  const walk = (list: Block[]) => list.forEach((block) => {
    widgets += block.widgets?.length ?? 0;
    walk(block.children ?? []);
  });
  walk(blocks);
  return [blocks.length, widgets];
}

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const frames = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function textNodes(root: Node): Text[] {
  const nodes: Text[] = [];
  const walker = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if ((node as Text).data.trim() !== '') nodes.push(node as Text);
  }
  return nodes;
}

/**
 * Plays operations on a rendered page. The host is the element of an
 * `<LpbLive>` component:
 *
 *     <div class="lpb-live-fit">                        host
 *       <div class="lpb-live" data-frame="16:9">        scaled to fit when framed
 *         <div class="lpb-live-viewport">page</div>     scrolls
 *         <aside class="lpb-live-narration">…</aside>   optional
 *
 * The player adds its own interface around the page, so every framework
 * gets it: the browser bar (`address`), the box that follows the node being
 * changed, the narration log with its clock and counts, and the empty state.
 */
export class LivePlayer {
  private payload: PagePayload | null = null;
  private initial: PagePayload | null = null;
  private history: LiveOp[] = [];
  private queue: LiveOp[] = [];
  private ended = false;
  private paused = false;
  private running = false;
  private destroyed = false;
  private generation = 0;
  private speed: number;
  private scale = 1;
  private resize: ResizeObserver | null = null;
  private reduced: boolean;
  private labels: Required<LiveLabels>;
  private began = 0;
  private ticker: ReturnType<typeof setInterval> | undefined;
  private focused: HTMLElement | null = null;
  private tracking = 0;
  private record: boolean;
  private marks: LiveMarker[] = [];
  private markStart: number | null = null;
  private keys: ((event: KeyboardEvent) => void) | null = null;
  /** Scenes the player holds on their still frame until the finale */
  private held = new Map<string, number>();
  /** Undoes a running overview finale */
  private undoOverview: (() => void) | null = null;

  constructor(private host: HTMLElement, private options: LivePlayerOptions) {
    this.speed = clamp(options.speed ?? 1, 0.5, 4);
    this.reduced = options.reducedMotion ?? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.labels = { ...DEFAULT_LABELS, ...options.labels };
    this.record = options.record ?? (typeof location !== 'undefined' && /[?&]record=1(&|$)/.test(location.search ?? ''));
    if (this.record && typeof document !== 'undefined') {
      this.keys = (event) => {
        if (event.shiftKey && (event.key === 'M' || event.key === 'm')) this.downloadMarkers();
      };
      document.addEventListener('keydown', this.keys);
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.resize = new ResizeObserver(() => this.fit());
      this.resize.observe(host);
    }
    this.fit();
  }

  /** Begin (or begin again) from a starting payload. */
  start(tree: PagePayload): void {
    this.generation++;
    this.initial = structuredClone(tree);
    this.payload = structuredClone(tree);
    this.history = [];
    this.queue = [];
    this.ended = false;
    this.running = false;
    this.chrome();
    this.marks = [];
    this.markStart = null;
    this.held.clear();
    this.undoOverview?.();
    this.undoOverview?.();
    this.began = Date.now();
    clearInterval(this.ticker);
    this.ticker = setInterval(() => this.tick(), 1000);
    this.tick();
    this.log()?.replaceChildren();
    this.host.querySelector('.lpb-live')?.classList.remove('lpb-live-finished');
    const badge = this.host.querySelector<HTMLElement>('.lpb-live-badge');
    if (badge) badge.textContent = this.labels.badge;
    this.busy(true);
    this.thinking(true);
    this.render();
  }

  push(ops: LiveOp[]): void {
    this.history.push(...ops);
    this.queue.push(...ops);
    void this.run();
  }

  /** No more operations will come. */
  end(): void {
    this.ended = true;
    void this.run();
  }

  pause(): void {
    this.paused = true;
  }

  play(): void {
    this.paused = false;
    void this.run();
  }

  setSpeed(speed: number): void {
    this.speed = clamp(speed, 0.5, 4);
  }

  setLoop(loop: boolean): void {
    this.options.loop = loop;
  }

  /** Scale a fixed frame to the host's width. */
  fit(): void {
    const stage = this.host.querySelector<HTMLElement>('.lpb-live');
    const size = LIVE_FRAMES[(stage?.dataset.frame ?? 'responsive') as keyof typeof LIVE_FRAMES];
    if (!stage) return;
    if (!size) {
      this.scale = 1;
      stage.style.transform = '';
      this.host.style.height = '';
      return;
    }
    this.scale = Math.min(1, (this.host.clientWidth || size[0]) / size[0]);
    stage.style.transform = `scale(${this.scale})`;
    this.host.style.height = `${size[1] * this.scale}px`;
  }

  destroy(): void {
    this.destroyed = true;
    this.generation++;
    this.resize?.disconnect();
    clearInterval(this.ticker);
    cancelAnimationFrame(this.tracking);
    if (this.keys) document.removeEventListener('keydown', this.keys);
    this.undoOverview?.();
  }

  /** Every operation played so far, with its start and end in ms from the first one (ADR 20). */
  markers(): LiveMarker[] {
    return this.marks.map((marker) => ({ ...marker }));
  }

  private downloadMarkers(): void {
    const doc = this.host.ownerDocument;
    const url = URL.createObjectURL(new Blob([JSON.stringify(this.markers(), null, 2)], { type: 'application/json' }));
    const link = doc.createElement('a');
    link.href = url;
    link.download = 'lpb-live-markers.json';
    doc.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private async run(): Promise<void> {
    if (this.running || this.destroyed || !this.payload) return;
    this.running = true;
    const generation = this.generation;
    try {
      while (this.queue.length && !this.paused && generation === this.generation) {
        const op = this.queue.shift()!;
        // Catch up with a backlog, up to maxCatchUp times faster
        const catchUp = clamp(1 + this.queue.length / 8, 1, this.options.maxCatchUp ?? 4);
        this.thinking(false);
        const now = performance.now();
        this.markStart ??= now;
        await this.step(op, this.speed * catchUp, generation);
        if (generation !== this.generation) break;
        const marker: LiveMarker = {
          seq: op.seq, op: op.op, id: op.id, widget: typeof op.node?.widget === 'string' ? op.node.widget : undefined,
          narration: op.narration, start: Math.round(now - this.markStart), end: Math.round(performance.now() - this.markStart),
        };
        this.marks.push(marker);
        this.options.onMarker?.(marker);
      }
    } finally {
      if (generation === this.generation) this.running = false;
    }
    if (generation !== this.generation || this.paused || this.queue.length) return;
    if (!this.ended) {
      this.thinking(true);
      return;
    }
    this.finish();
    this.options.onEnd?.();
    if (this.options.loop && this.initial) {
      await wait(2500);
      if (generation !== this.generation || this.destroyed) return;
      const ops = this.history;
      this.start(this.initial);
      this.ended = true;
      this.push(ops);
    }
  }

  private finish(): void {
    this.busy(false);
    this.thinking(false);
    clearInterval(this.ticker);
    this.tick();
    this.focus(null);
    this.entry(this.labels.done, 'lpb-live-log-done');
    this.host.querySelector('.lpb-live')?.classList.add('lpb-live-finished');
    const badge = this.host.querySelector<HTMLElement>('.lpb-live-badge');
    if (badge) badge.textContent = this.labels.badgeDone;
    // Scenes held at their still frame while building follow the scroll again
    this.held.clear();
    this.host.querySelectorAll<HTMLElement>('.lpb-live-viewport [data-lpb-held]').forEach((scene) => scene.dispatchEvent(new CustomEvent(SCENE_RELEASE_EVENT)));
    const finale = this.options.finale ?? 'auto';
    if (!finale) return;
    const generation = this.generation;
    setTimeout(() => {
      if (generation !== this.generation || this.destroyed) return;
      if (this.reduced || finale === true) return this.toTop(this.reduced ? 'auto' : 'smooth');
      const kind = finale === 'auto' ? (this.long() ? 'tour' : 'overview') : finale;
      if (kind === 'tour') return void this.tour(generation);
      this.toTop('smooth');
      void this.overview(generation);
    }, this.reduced ? 0 : 900);
  }

  /** Scenes the player held keep their still frame when a re-render replaced their element. */
  private rehold(): void {
    for (const [id, at] of this.held) {
      this.element(id)?.querySelectorAll<HTMLElement>('[data-lpb="scene"]:not([data-lpb-held])').forEach((scene) => {
        scene.dispatchEvent(new CustomEvent(SCENE_SEEK_EVENT, { detail: { progress: at, hold: true } }));
      });
    }
  }

  /** Whether the page is more than three screens tall. */
  private long(): boolean {
    const viewport = this.host.querySelector<HTMLElement>('.lpb-live-viewport');
    if (!viewport) return false;
    const scroller = this.scroller();
    const visible = scroller ? scroller.clientHeight : window.innerHeight;
    return (scroller ? scroller.scrollHeight : viewport.scrollHeight) > visible * 3;
  }

  /**
   * Scroll through the page at a steady speed (ADR 20), slower inside
   * scroll-driven scenes so each plays for at least 2.5 s, then back to the top.
   */
  private async tour(generation: number): Promise<void> {
    const scroller = this.scroller();
    const viewport = this.host.querySelector<HTMLElement>('.lpb-live-viewport');
    if (!viewport) return;
    const get = () => (scroller ? scroller.scrollTop : window.scrollY);
    const set = (top: number) => (scroller ? scroller.scrollTo({ top }) : window.scrollTo({ top }));
    const visible = scroller ? scroller.clientHeight : window.innerHeight;
    const total = (scroller ? scroller.scrollHeight : document.documentElement.scrollHeight) - visible;
    if (total <= 0) return;
    // Positions in the scroller's own (unscaled) pixels
    const originTop = (scroller ?? document.documentElement).getBoundingClientRect().top;
    const offset = (element: Element) => (element.getBoundingClientRect().top - originTop) / this.scale + (scroller ? scroller.scrollTop : 0);
    const scenes = Array.from(viewport.querySelectorAll<HTMLElement>('.lpb-scene[data-lpb-mode="scroll"]')).map((scene) => {
      const start = offset(scene);
      const stage = scene.querySelector<HTMLElement>('.lpb-scene__stage');
      const range = (scene.getBoundingClientRect().height - (stage?.getBoundingClientRect().height ?? 0)) / this.scale;
      return { start, end: start + Math.max(0, range) };
    });
    const speed = Math.max(((this.options.tourSpeed ?? 700) * this.speed) / 1000, total / (this.options.tourMaxMs ?? 60000));

    set(0);
    await wait(600);
    let position = 0;
    let last = performance.now();
    await new Promise<void>((resolve) => {
      const step = (now: number) => {
        if (generation !== this.generation || this.destroyed) return resolve();
        const dt = Math.min(64, now - last);
        last = now;
        const inside = scenes.find((scene) => position >= scene.start && position < scene.end);
        const rate = inside ? Math.min(speed, (inside.end - inside.start) / 2500) : speed;
        position = Math.min(total, position + rate * dt);
        set(position);
        if (position >= total || Math.abs(get() - position) > visible) return resolve();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    if (generation !== this.generation || this.destroyed) return;
    await wait(1000);
    if (generation !== this.generation || this.destroyed) return;
    this.toTop('smooth');
  }

  private scroller(): HTMLElement | null {
    const viewport = this.host.querySelector<HTMLElement>('.lpb-live-viewport');
    return viewport && getComputedStyle(viewport).overflowY !== 'visible' ? viewport : null;
  }

  private toTop(behavior: ScrollBehavior): void {
    const scroller = this.scroller();
    if (scroller) scroller.scrollTo?.({ top: 0, behavior });
    else this.host.scrollIntoView?.({ block: 'start', behavior });
  }

  /** Zoom out until the whole page fits the visible area, hold, and zoom back in. */
  private async overview(generation: number): Promise<void> {
    const stage = this.host.querySelector<HTMLElement>('.lpb-live');
    const viewport = this.host.querySelector<HTMLElement>('.lpb-live-viewport');
    if (!stage || !viewport) return;
    await wait(900);
    if (generation !== this.generation) return;
    const scroller = this.scroller();
    const bar = this.host.querySelector<HTMLElement>('.lpb-live-bar')?.offsetHeight ?? 0;
    const visible = scroller ? scroller.clientHeight : window.innerHeight - bar;
    const height = viewport.scrollHeight;
    if (height <= visible * 1.1) return;
    const scale = Math.max(0.1, (visible - 64) / height);
    scroller?.scrollTo({ top: 0 });
    stage.classList.add('lpb-live-overview');
    viewport.style.height = `${height}px`;
    const out = [{ transform: 'none' }, { transform: `translateY(32px) scale(${scale})` }];
    const animations: Animation[] = [];
    // Also undone by a restart or destroy, so the stage never stays zoomed out
    const undo = () => {
      animations.forEach((animation) => animation.cancel());
      viewport.style.height = '';
      stage.classList.remove('lpb-live-overview');
      if (this.undoOverview === undo) this.undoOverview = null;
    };
    this.undoOverview = undo;
    const zoom = viewport.animate(out, { duration: 1500, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'forwards' });
    animations.push(zoom);
    await zoom.finished.catch(() => undefined);
    await wait(3800);
    if (generation !== this.generation || this.undoOverview !== undo) return;
    const back = viewport.animate([...out].reverse(), { duration: 1300, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'forwards' });
    animations.push(back);
    await back.finished.catch(() => undefined);
    undo();
  }

  private async step(op: LiveOp, speed: number, generation: number): Promise<void> {
    const pace = (ms: number) => (this.reduced ? 0 : ms / speed);
    const base = this.options.stepMs ?? 450;
    if (op.narration) this.say(op.narration);
    if (op.op === 'narrate') return wait(Math.max(pace(base * 2), 200));

    const before = op.id ? this.element(op.id) : null;
    const oldText = before?.textContent ?? '';
    const oldRect = op.op === 'move' ? before?.getBoundingClientRect() : undefined;

    if (op.op === 'remove' && before && !this.reduced) {
      this.reveal(before);
      this.focus(before, op);
      before.classList.add('lpb-live-leave');
      await wait(pace(base));
    }

    this.payload = applyLiveOp(this.payload!, op);
    if (op.op === 'page') this.options.onTitle?.(op.title ?? '');
    this.render();
    await frames();
    if (generation !== this.generation) return;
    this.rehold();

    const element = op.id && op.op !== 'remove' ? this.element(op.id) : null;
    if (!element) {
      if (op.op === 'remove') this.focus(null);
      return wait(pace(base / 2));
    }
    this.reveal(element);
    this.focus(element, op);

    let typing = 0;
    if (op.op === 'insert') {
      element.classList.add(this.entrance(op));
      if (op.kind === 'widget') typing = this.type(element, 0, pace);
    } else if (op.op === 'update') {
      element.classList.add('lpb-live-flash');
      const text = element.textContent ?? '';
      let common = 0;
      while (common < oldText.length && common < text.length && oldText[common] === text[common]) common++;
      let tail = 0;
      while (tail < oldText.length - common && tail < text.length - common && oldText[oldText.length - 1 - tail] === text[text.length - 1 - tail]) tail++;
      if (op.kind === 'widget' && text !== oldText) typing = this.type(element, common, pace, tail);
    } else if (op.op === 'move' && oldRect && !this.reduced) {
      const rect = element.getBoundingClientRect();
      element.animate(
        [{ transform: `translate(${(oldRect.left - rect.left) / this.scale}px, ${(oldRect.top - rect.top) / this.scale}px)` }, { transform: 'none' }],
        { duration: pace(base), easing: 'cubic-bezier(.2,.8,.2,1)' },
      );
    }
    // A node changed again later in the queue previews once, after its last change
    const again = this.queue.some((next) => next.id === op.id && next.op !== 'narrate');
    const preview = again ? Promise.resolve() : this.preview(element, op.id, pace, generation);

    await Promise.all([wait(Math.max(pace(base), typing)), preview]);
    element.classList.remove('lpb-live-enter', 'lpb-live-enter-block', 'lpb-live-enter-media', 'lpb-live-flash');
  }

  /** Root sections are revealed like a curtain, media scale in, the rest slides in. */
  private entrance(op: LiveOp): string {
    if (op.kind === 'block') return op.parent == null ? 'lpb-live-enter-block' : 'lpb-live-enter';
    return MEDIA_WIDGETS.has(String(op.node?.widget ?? '')) ? 'lpb-live-enter-media' : 'lpb-live-enter';
  }

  private render(): void {
    const blocks = this.payload?.blocks ?? [];
    const viewport = this.host.querySelector<HTMLElement>('.lpb-live-viewport');
    if (blocks.length === 0) viewport?.setAttribute('data-empty', this.labels.empty);
    else viewport?.removeAttribute('data-empty');
    const stats = this.host.querySelector<HTMLElement>('.lpb-live-stats');
    if (stats) stats.textContent = this.labels.stats(...countNodes(blocks));
    this.options.onTree(this.payload!);
  }

  private element(id: string): HTMLElement | null {
    return this.host.querySelector<HTMLElement>(`.lpb-live-viewport .${nodeClass(id)}`);
  }

  private reveal(element: HTMLElement): void {
    element.scrollIntoView?.({ block: 'center', behavior: this.reduced ? 'auto' : 'smooth' });
  }

  /**
   * The player's own interface, added once to the component's markup:
   * browser bar, focus layer and the narration log.
   */
  private chrome(): void {
    const stage = this.host.querySelector<HTMLElement>('.lpb-live');
    if (!stage) return;
    if (this.record) {
      // Recording (ADR 20): a 16:9 frame unless the component asked for another
      stage.classList.add('lpb-live-record');
      if (!stage.dataset.frame || stage.dataset.frame === 'responsive') {
        stage.dataset.frame = '16:9';
        this.fit();
      }
    }
    const doc = stage.ownerDocument;
    const make = (tag: string, className: string, text?: string) => {
      const element = doc.createElement(tag);
      element.className = className;
      if (text !== undefined) element.textContent = text;
      return element;
    };

    if (this.options.address && !stage.querySelector('.lpb-live-bar')) {
      const bar = make('div', 'lpb-live-bar');
      bar.setAttribute('aria-hidden', 'true');
      bar.append(make('span', 'lpb-live-bar-dots'), make('span', 'lpb-live-bar-address', this.options.address));
      stage.prepend(bar);
      stage.setAttribute('data-bar', '');
    }

    if ((this.options.focus ?? true) && !stage.querySelector('.lpb-live-layer')) {
      const layer = make('div', 'lpb-live-layer');
      layer.setAttribute('aria-hidden', 'true');
      const box = make('div', 'lpb-live-focus');
      const tag = make('span', 'lpb-live-focus-tag');
      tag.append(make('b', 'lpb-live-focus-agent', this.options.agent ?? 'AI'), make('span', 'lpb-live-focus-node'));
      box.append(tag);
      layer.append(box);
      stage.append(layer);
    }

    const panel = stage.querySelector<HTMLElement>('.lpb-live-narration');
    if (panel && !panel.querySelector('.lpb-live-log')) {
      const head = make('header', 'lpb-live-head');
      head.setAttribute('aria-hidden', 'true');
      const row = make('div', 'lpb-live-head-row');
      row.append(make('span', 'lpb-live-badge', this.labels.badge), make('time', 'lpb-live-clock', '00:00'));
      head.append(row, make('span', 'lpb-live-title', this.labels.title));
      const log = make('ol', 'lpb-live-log');
      log.setAttribute('aria-hidden', 'true');
      const thinking = make('div', 'lpb-live-dots');
      thinking.setAttribute('aria-hidden', 'true');
      thinking.append(make('i', ''), make('i', ''), make('i', ''));
      const stats = make('footer', 'lpb-live-stats');
      stats.setAttribute('aria-hidden', 'true');
      // The plain line stays for screen readers (the panel is aria-live)
      panel.classList.add('lpb-live-panel');
      panel.prepend(head);
      panel.append(log, thinking, stats);
    }
  }

  private log(): HTMLElement | null {
    return this.host.querySelector<HTMLElement>('.lpb-live-log');
  }

  private entry(text: string, className = ''): void {
    const log = this.log();
    if (!log) return;
    log.querySelector('.is-current')?.classList.remove('is-current');
    const item = log.ownerDocument.createElement('li');
    item.className = `is-current ${className}`.trim();
    const time = log.ownerDocument.createElement('time');
    time.textContent = clock(Date.now() - this.began);
    const body = log.ownerDocument.createElement('p');
    body.textContent = text;
    item.append(time, body);
    log.append(item);
    log.scrollTo?.({ top: log.scrollHeight, behavior: this.reduced ? 'auto' : 'smooth' });
  }

  private tick(): void {
    const target = this.host.querySelector<HTMLElement>('.lpb-live-clock');
    if (target) target.textContent = clock(Date.now() - this.began);
  }

  /** Move the focus box to a node (null hides it); it follows the node while it grows. */
  private focus(element: HTMLElement | null, op?: LiveOp): void {
    const box = this.host.querySelector<HTMLElement>('.lpb-live-focus');
    if (!box) return;
    this.focused = element;
    cancelAnimationFrame(this.tracking);
    if (!element || !op) {
      box.classList.remove('is-visible');
      return;
    }
    const name = box.querySelector<HTMLElement>('.lpb-live-focus-node');
    if (name) name.textContent = this.labels.node(op);
    box.dataset.kind = op.kind ?? '';
    box.dataset.op = op.op;
    box.classList.add('is-visible');
    const follow = () => {
      if (this.focused !== element || !element.isConnected) return;
      const stage = this.host.querySelector<HTMLElement>('.lpb-live');
      const viewport = this.host.querySelector<HTMLElement>('.lpb-live-viewport');
      if (!stage || !viewport) return;
      const origin = stage.getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      const clip = viewport.getBoundingClientRect();
      const pad = 6;
      const top = (rect.top - origin.top) / this.scale - pad;
      const left = (rect.left - origin.left) / this.scale - pad;
      box.style.transform = `translate(${left}px, ${top}px)`;
      box.style.width = `${rect.width / this.scale + pad * 2}px`;
      box.style.height = `${rect.height / this.scale + pad * 2}px`;
      // Keep the tag inside the visible part of the page
      box.classList.toggle('is-below', rect.top - clip.top < 40 * this.scale);
      this.tracking = requestAnimationFrame(follow);
    };
    follow();
  }

  /**
   * Type the element's text from a character on, with a caret. The last
   * `keep` characters (unchanged by an update) stay in place meanwhile.
   *
   * @returns The duration in ms
   */
  private type(element: HTMLElement, from: number, pace: (ms: number) => number, keep = 0): number {
    const nodes = textNodes(element);
    const full = nodes.map((node) => node.data);
    const total = full.reduce((sum, text) => sum + text.length, 0);
    const end = Math.max(from, total - keep);
    const duration = pace(clamp((end - from) * 22, 0, 2400));
    if (duration <= 0 || end <= from) return 0;

    // Characters before `count` and from `end` on are shown; the caret
    // follows the text node being typed
    let caret: Element | null = null;
    const show = (count: number) => {
      let offset = 0;
      let at: Element | null = null;
      nodes.forEach((node, index) => {
        const text = full[index];
        let visible = '';
        for (let i = 0; i < text.length; i++) {
          if (offset + i < count || offset + i >= end) visible += text[i];
        }
        node.data = visible;
        if (!at && count <= offset + text.length) at = node.parentElement;
        offset += text.length;
      });
      if (at !== caret) {
        caret?.classList.remove('lpb-live-caret');
        (at as Element | null)?.classList.add('lpb-live-caret');
        caret = at;
      }
    };
    show(from);
    element.classList.add('lpb-live-typing');
    const began = performance.now();
    const tick = () => {
      const done = Math.min(1, (performance.now() - began) / duration);
      show(Math.round(from + (end - from) * done));
      if (done < 1 && element.isConnected) requestAnimationFrame(tick);
      else {
        show(total);
        caret?.classList.remove('lpb-live-caret');
        element.classList.remove('lpb-live-typing');
      }
    };
    requestAnimationFrame(tick);
    return duration;
  }

  /**
   * Scenes play through and stay on their still frame (ADR 20); scrollytelling walks its steps.
   *
   * @returns When the preview is over
   */
  private async preview(element: HTMLElement, id: string | undefined, pace: (ms: number) => number, generation: number): Promise<void> {
    const scrolly = element.querySelector<HTMLElement>('[data-lpb="scrolly"]');
    const steps = scrolly?.querySelectorAll('.lpb-scrolly__step').length ?? 0;
    const walk = pace(1600);
    for (let step = 1; scrolly && step < steps && walk > 0; step++) {
      setTimeout(() => scrolly.dispatchEvent(new CustomEvent(SCROLLY_GOTO_EVENT, { detail: { step } })), (walk / steps) * step);
    }

    const scene = element.querySelector<HTMLElement>('[data-lpb="scene"]');
    if (!scene) return;
    const still = sceneProgress(scene.dataset.staticAt, 1);
    const seek = (progress: number) => scene.dispatchEvent(new CustomEvent(SCENE_SEEK_EVENT, { detail: { progress, hold: true } }));
    if (id) this.held.set(id, still);
    if (this.reduced) {
      seek(still);
      return;
    }

    // The whole stage in view, with its pictures decoded, before it moves
    scene.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    const images = Array.from(scene.querySelectorAll<HTMLImageElement>('.lpb-scene__layer img')).filter((img) => img.getAttribute('loading') !== 'lazy');
    await Promise.race([Promise.all(images.map((img) => img.decode?.().catch(() => undefined))), wait(1500)]);
    if (generation !== this.generation || !scene.isConnected) return;

    const tween = (from: number, to: number, duration: number) => new Promise<void>((resolve) => {
      const began = performance.now();
      const tick = () => {
        if (generation !== this.generation || !scene.isConnected) return resolve();
        const t = Math.min(1, (performance.now() - began) / duration);
        seek(from + (to - from) * t);
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    await tween(0, 1, Math.max(1500, pace(this.options.sceneMs ?? 3000)));
    await wait(600);
    if (still < 1) await tween(1, still, 500);
  }

  private say(text: string): void {
    const target = this.host.querySelector<HTMLElement>('.lpb-live-say');
    if (target) target.textContent = text;
    this.entry(text);
  }

  private thinking(on: boolean): void {
    this.host.querySelector('.lpb-live-narration')?.classList.toggle('lpb-live-thinking', on);
    if (on) this.focus(null);
  }

  private busy(on: boolean): void {
    const viewport = this.host.querySelector('.lpb-live-viewport');
    if (on) viewport?.setAttribute('aria-busy', 'true');
    else viewport?.removeAttribute('aria-busy');
  }
}

/** What an `<LpbLive>` plays: a live session URL, or a finished tree to build again. */
export interface LiveSource {
  url?: string | null;
  tree?: PagePayload | null;
  /** Narration per root block when replaying a tree. */
  narrate?: (block: Block, index: number) => string | undefined;
  pollMs?: number;
}

/**
 * Feed a player from a source.
 *
 * @returns A function that disconnects
 */
export function playLive(player: LivePlayer, source: LiveSource): () => void {
  if (source.url) {
    return connectLive(source.url, { onStart: (tree) => player.start(tree), onOps: (ops) => player.push(ops), onEnd: () => player.end() }, { pollMs: source.pollMs });
  }
  if (source.tree) {
    const { start, ops } = timelineFromTree(source.tree, source.narrate);
    player.start(start);
    player.push(ops);
    player.end();
  }
  return () => undefined;
}
