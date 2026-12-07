import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LivePlayer, applyLiveOp, connectLive, renderPage, renderToString, timelineFromTree, type LiveOp, type LivePlayerOptions, type PagePayload } from '../src/index.js';
import { instance, payload } from './helpers.js';

/** Operations computed by the server's TreeDiff (lpb tests/Unit/Live), with the trees around them */
const diff = JSON.parse(readFileSync(resolve(__dirname, 'live-diff.json'), 'utf8'));

const heading = (text: string) => instance('heading', { text, tag: 'h2' });
const block = (id: string, widgets = [] as PagePayload['blocks'][number]['widgets'], children = [] as PagePayload['blocks']) => ({ id, type: 'flex' as const, styles: [], widgets, children });

describe('applyLiveOp', () => {
  it('reaches the new tree from the server operations', () => {
    const start = payload(diff.before);
    const end = (diff.ops as LiveOp[]).reduce(applyLiveOp, start);
    expect(end.blocks).toEqual(diff.after);
    expect(start.blocks).toEqual(diff.before);
  });

  it('changes the title and ignores unknown nodes', () => {
    const page = payload([]);
    expect(applyLiveOp(page, { seq: 1, op: 'page', title: 'New' }).page.title).toBe('New');
    expect(applyLiveOp(page, { seq: 2, op: 'move', kind: 'block', id: 'X', parent: null, after: null })).toBe(page);
    expect(applyLiveOp(page, { seq: 3, op: 'insert', kind: 'widget', id: 'W', parent: 'X', after: null, node: {} })).toBe(page);
    expect(applyLiveOp(page, { seq: 4, op: 'narrate', narration: 'Thinking' })).toBe(page);
  });
});

describe('timelineFromTree', () => {
  it('builds a finished page in reading order', () => {
    const tree = payload([block('A', [heading('One'), heading('Two')], [block('A1')]), block('B')]);
    const { start, ops } = timelineFromTree(tree, (_, index) => (index === 1 ? 'Now the footer' : undefined));

    expect(start.blocks).toEqual([]);
    expect(start.page.title).toBe('Home');
    expect(ops.map((op) => op.id)).toEqual(['A', tree.blocks[0].widgets[0].id, tree.blocks[0].widgets[1].id, 'A1', 'B']);
    expect(ops.map((op) => op.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(ops[4]).toMatchObject({ parent: null, after: 'A', narration: 'Now the footer' });
    expect(ops.reduce(applyLiveOp, start).blocks).toEqual(tree.blocks);
  });
});

describe('connectLive', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const response = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;

  it('polls after the last operation until the session ends', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', undefined);
    const tree = payload([]);
    const fetch = vi.fn()
      .mockResolvedValueOnce(response({ tree, ops: [{ seq: 1, op: 'narrate', narration: 'Hi' }], next: 1, ended: false }))
      .mockResolvedValueOnce(response({ tree: null, ops: [{ seq: 2, op: 'page', title: 'T' }], next: 2, ended: true }));
    const handlers = { onStart: vi.fn(), onOps: vi.fn(), onEnd: vi.fn() };

    connectLive('https://site.test/lpb/api/live/tok?expires=1&signature=s', handlers, { fetch, pollMs: 100 });
    await vi.advanceTimersByTimeAsync(0);
    expect(handlers.onStart).toHaveBeenCalledWith(tree);
    expect(handlers.onOps).toHaveBeenLastCalledWith([{ seq: 1, op: 'narrate', narration: 'Hi' }]);

    await vi.advanceTimersByTimeAsync(100);
    expect(fetch.mock.calls[1][0]).toBe('https://site.test/lpb/api/live/tok?expires=1&signature=s&after=1');
    expect(handlers.onEnd).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('streams with EventSource and falls back to polling after two silent failures', async () => {
    const sources: FakeSource[] = [];
    class FakeSource {
      listeners: Record<string, Array<(event: any) => void>> = {};
      closed = false;
      constructor(public url: string) { sources.push(this); }
      addEventListener(name: string, listener: (event: any) => void) { (this.listeners[name] ??= []).push(listener); }
      emit(name: string, data?: unknown) { for (const listener of this.listeners[name] ?? []) listener({ data: data === undefined ? '' : JSON.stringify(data) }); }
      close() { this.closed = true; }
    }
    vi.stubGlobal('EventSource', FakeSource);
    const fetch = vi.fn().mockResolvedValue(response({ tree: null, ops: [], next: 3, ended: true }));
    const handlers = { onStart: vi.fn(), onOps: vi.fn(), onEnd: vi.fn() };

    connectLive('https://site.test/live/tok?signature=s', handlers, { fetch });
    const source = sources[0];
    source.emit('start', { tree: payload([]) });
    source.emit('op', { seq: 1, op: 'narrate' });
    source.emit('op', { seq: 1, op: 'narrate' });
    expect(handlers.onStart).toHaveBeenCalledOnce();
    expect(handlers.onOps).toHaveBeenCalledOnce();

    // A stream that closed after messages is a normal reconnect; two silent ones are not
    source.emit('error');
    source.emit('open');
    source.emit('error');
    expect(source.closed).toBe(false);
    source.emit('open');
    source.emit('error');
    expect(source.closed).toBe(true);
    await Promise.resolve();
    expect(fetch.mock.calls[0][0]).toContain('after=1');
  });
});

describe('LivePlayer', () => {
  afterEach(() => vi.useRealTimers());

  function mount(extra: Partial<LivePlayerOptions> = {}) {
    document.body.innerHTML = '<div class="lpb-live-fit"><div class="lpb-live" data-frame="16:9" data-narration="right"><div class="lpb-live-viewport"></div><aside class="lpb-live-narration" aria-live="polite"><span class="lpb-live-say"></span></aside></div></div>';
    const host = document.querySelector<HTMLElement>('.lpb-live-fit')!;
    const viewport = host.querySelector<HTMLElement>('.lpb-live-viewport')!;
    const trees: PagePayload[] = [];
    const onEnd = vi.fn();
    const player = new LivePlayer(host, {
      onTree: (tree) => {
        trees.push(tree);
        viewport.innerHTML = renderToString(renderPage(tree));
      },
      onEnd,
      reducedMotion: true,
      ...extra,
    });
    return { host, viewport, trees, onEnd, player };
  }

  it('plays operations in order, narrates and marks the page busy until the end', async () => {
    const { host, viewport, trees, onEnd, player } = mount();
    const tree = payload([block('A', [heading('Hello')])]);
    const { start, ops } = timelineFromTree(tree);
    ops[0].narration = 'Adding the hero';

    player.start(start);
    expect(viewport.getAttribute('aria-busy')).toBe('true');
    expect(host.querySelector('.lpb-live-narration')!.classList.contains('lpb-live-thinking')).toBe(true);

    player.push(ops);
    player.end();
    await vi.waitFor(() => expect(onEnd).toHaveBeenCalled());

    expect(trees.map((item) => item.blocks.length)).toEqual([0, 1, 1]);
    expect(viewport.textContent).toContain('Hello');
    expect(host.querySelector('.lpb-live-say')!.textContent).toBe('Adding the hero');
    expect(viewport.hasAttribute('aria-busy')).toBe(false);
    expect(host.querySelector('.lpb-live-narration')!.classList.contains('lpb-live-thinking')).toBe(false);
  });

  it('waits while paused and scales a fixed frame to the host', async () => {
    const { host, trees, player } = mount();
    Object.defineProperty(host, 'clientWidth', { value: 640 });
    player.fit();
    expect(host.querySelector<HTMLElement>('.lpb-live')!.style.transform).toBe('scale(0.5)');
    expect(host.style.height).toBe('360px');

    player.start(payload([]));
    player.pause();
    player.push(timelineFromTree(payload([block('A')])).ops);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(trees).toHaveLength(1);

    player.play();
    await vi.waitFor(() => expect(trees).toHaveLength(2));
  });

  it('adds its own interface: browser bar, focus box, narration log, counts and the empty page', async () => {
    const { host, viewport, onEnd, player } = mount({
      address: 'bakery.example.com',
      agent: 'Claude',
      labels: { title: 'Bakery', badge: 'AO VIVO', badgeDone: 'PRONTO', empty: 'Lendo os dados', done: 'Página pronta', stats: (s, w) => `${s}/${w}` },
    });
    const { start, ops } = timelineFromTree(payload([block('A', [heading('Hello'), heading('World')])]));
    ops[0].narration = 'Adding the hero';

    player.start(start);
    expect(host.querySelector('.lpb-live-bar-address')!.textContent).toBe('bakery.example.com');
    expect(host.querySelector('.lpb-live')!.hasAttribute('data-bar')).toBe(true);
    expect(host.querySelector('.lpb-live-focus-agent')!.textContent).toBe('Claude');
    expect(host.querySelector('.lpb-live-title')!.textContent).toBe('Bakery');
    expect(host.querySelector('.lpb-live-badge')!.textContent).toBe('AO VIVO');
    expect(viewport.getAttribute('data-empty')).toBe('Lendo os dados');
    expect(host.querySelector('.lpb-live-stats')!.textContent).toBe('0/0');

    player.push(ops);
    player.end();
    await vi.waitFor(() => expect(onEnd).toHaveBeenCalled());

    expect(viewport.hasAttribute('data-empty')).toBe(false);
    expect(host.querySelector('.lpb-live-stats')!.textContent).toBe('1/2');
    expect([...host.querySelectorAll('.lpb-live-log p')].map((item) => item.textContent)).toEqual(['Adding the hero', 'Página pronta']);
    expect(host.querySelector('.lpb-live-log .is-current p')!.textContent).toBe('Página pronta');
    expect(host.querySelector('.lpb-live-badge')!.textContent).toBe('PRONTO');
    expect(host.querySelector('.lpb-live')!.classList.contains('lpb-live-finished')).toBe(true);
    expect(host.querySelector('.lpb-live-focus')!.classList.contains('is-visible')).toBe(false);
    // The plain line stays for screen readers
    expect(host.querySelector('.lpb-live-say')!.textContent).toBe('Adding the hero');
  });

  it('starts again with a clean log and no interface it was not asked for', () => {
    const { host, player } = mount({ focus: false });
    player.start(payload([]));
    player.start(payload([]));
    expect(host.querySelector('.lpb-live-bar')).toBeNull();
    expect(host.querySelector('.lpb-live-focus')).toBeNull();
    expect(host.querySelectorAll('.lpb-live-head')).toHaveLength(1);
    expect(host.querySelector('.lpb-live-log')!.children).toHaveLength(0);
  });
});
