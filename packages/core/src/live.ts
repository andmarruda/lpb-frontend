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
import { SCENE_SEEK_EVENT } from './scene-behavior.js';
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
}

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
  private resize: ResizeObserver | null = null;
  private reduced: boolean;

  constructor(private host: HTMLElement, private options: LivePlayerOptions) {
    this.speed = clamp(options.speed ?? 1, 0.5, 4);
    this.reduced = options.reducedMotion ?? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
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
    this.busy(true);
    this.thinking(true);
    this.options.onTree(this.payload);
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
      stage.style.transform = '';
      this.host.style.height = '';
      return;
    }
    const scale = Math.min(1, (this.host.clientWidth || size[0]) / size[0]);
    stage.style.transform = `scale(${scale})`;
    this.host.style.height = `${size[1] * scale}px`;
  }

  destroy(): void {
    this.destroyed = true;
    this.generation++;
    this.resize?.disconnect();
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
        await this.step(op, this.speed * catchUp, generation);
      }
    } finally {
      if (generation === this.generation) this.running = false;
    }
    if (generation !== this.generation || this.paused || this.queue.length) return;
    if (!this.ended) {
      this.thinking(true);
      return;
    }
    this.busy(false);
    this.thinking(false);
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
      before.classList.add('lpb-live-leave');
      await wait(pace(base));
    }

    this.payload = applyLiveOp(this.payload!, op);
    if (op.op === 'page') this.options.onTitle?.(op.title ?? '');
    this.options.onTree(this.payload);
    await frames();
    if (generation !== this.generation) return;

    const element = op.id && op.op !== 'remove' ? this.element(op.id) : null;
    if (!element) return wait(pace(base / 2));
    this.reveal(element);

    let typing = 0;
    if (op.op === 'insert') {
      element.classList.add('lpb-live-enter');
      if (op.kind === 'widget') typing = this.type(element, 0, pace);
    } else if (op.op === 'update') {
      element.classList.add('lpb-live-flash');
      const text = element.textContent ?? '';
      let common = 0;
      while (common < oldText.length && common < text.length && oldText[common] === text[common]) common++;
      if (op.kind === 'widget' && text !== oldText) typing = this.type(element, common, pace);
    } else if (op.op === 'move' && oldRect && !this.reduced) {
      const rect = element.getBoundingClientRect();
      element.animate(
        [{ transform: `translate(${oldRect.left - rect.left}px, ${oldRect.top - rect.top}px)` }, { transform: 'none' }],
        { duration: pace(base), easing: 'cubic-bezier(.2,.8,.2,1)' },
      );
    }
    this.preview(element, pace);

    await wait(Math.max(pace(base), typing));
    element.classList.remove('lpb-live-enter', 'lpb-live-flash');
  }

  private element(id: string): HTMLElement | null {
    return this.host.querySelector<HTMLElement>(`.${nodeClass(id)}`);
  }

  private reveal(element: HTMLElement): void {
    element.scrollIntoView?.({ block: 'center', behavior: this.reduced ? 'auto' : 'smooth' });
  }

  /**
   * Type the element's text from a character on, with a caret.
   *
   * @returns The duration in ms
   */
  private type(element: HTMLElement, from: number, pace: (ms: number) => number): number {
    const nodes = textNodes(element);
    const full = nodes.map((node) => node.data);
    const total = full.reduce((sum, text) => sum + text.length, 0);
    const duration = pace(clamp((total - from) * 22, 0, 2400));
    if (duration <= 0 || total <= from) return 0;

    const show = (count: number) => {
      let left = count;
      nodes.forEach((node, index) => {
        const text = full[index];
        node.data = left >= text.length ? text : text.slice(0, Math.max(0, left));
        left -= text.length;
      });
    };
    show(from);
    element.classList.add('lpb-live-typing');
    const began = performance.now();
    const tick = () => {
      const done = Math.min(1, (performance.now() - began) / duration);
      show(Math.round(from + (total - from) * done));
      if (done < 1 && element.isConnected) requestAnimationFrame(tick);
      else {
        show(total);
        element.classList.remove('lpb-live-typing');
      }
    };
    requestAnimationFrame(tick);
    return duration;
  }

  /** Scenes play through, scrollytelling walks its steps. */
  private preview(element: HTMLElement, pace: (ms: number) => number): void {
    const duration = pace(1600);
    const scene = element.querySelector<HTMLElement>('[data-lpb="scene"]');
    if (scene && duration > 0) {
      const began = performance.now();
      const tick = () => {
        const progress = Math.min(1, (performance.now() - began) / duration);
        scene.dispatchEvent(new CustomEvent(SCENE_SEEK_EVENT, { detail: { progress } }));
        if (progress < 1 && scene.isConnected) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    const scrolly = element.querySelector<HTMLElement>('[data-lpb="scrolly"]');
    const steps = scrolly?.querySelectorAll('.lpb-scrolly__step').length ?? 0;
    for (let step = 1; scrolly && step < steps && duration > 0; step++) {
      setTimeout(() => scrolly.dispatchEvent(new CustomEvent(SCROLLY_GOTO_EVENT, { detail: { step } })), (duration / steps) * step);
    }
  }

  private say(text: string): void {
    const target = this.host.querySelector<HTMLElement>('.lpb-live-say');
    if (target) target.textContent = text;
  }

  private thinking(on: boolean): void {
    this.host.querySelector('.lpb-live-narration')?.classList.toggle('lpb-live-thinking', on);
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
