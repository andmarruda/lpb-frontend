import { describe, expect, it } from 'vitest';
import { isUlid, TreeStore, ulid, type WorkingTree } from '../src/index.js';

const tree = (): WorkingTree => ({ format_version: 1, page: { id: 'p', slug: 'home', title: 'Home', seo: null, metatags: [] }, template: null, revision_id: null, design_version: null, tree_version: 3, blocks: [] });

describe('TreeStore', () => {
  it('inserts, moves, updates, duplicates and removes nodes', () => {
    const store = new TreeStore(tree());
    const a = store.insertBlock(null, 0);
    const b = store.insertBlock(null, 1, 'grid');
    const child = store.insertBlock(a, 0);
    const w = store.insertWidget(a, 0, 'heading', { text: 'Hi' });

    expect(store.tree.blocks.map((x) => x.id)).toEqual([a, b]);
    expect(isUlid(w)).toBe(true);

    store.move(w, b, 0);
    expect(store.find(w)?.parent?.id).toBe(b);
    store.move(child, null, 0);
    expect(store.tree.blocks.map((x) => x.id)).toEqual([child, a, b]);
    expect(() => store.move(a, a, 0)).toThrow();

    store.update(w, { config: { text: 'Hello' } });
    expect((store.find(w)!.node as any).config.text).toBe('Hello');
    store.update(b, { type: 'flex', styles: [{ breakpoint: null, state: null, props: { gap: '4px' } }] });
    expect(store.find(b)!.node).toMatchObject({ type: 'flex' });

    const copy = store.duplicate(b);
    expect(store.tree.blocks.map((x) => x.id)).toEqual([child, a, b, copy]);
    expect(store.find(copy)!.kind).toBe('block');
    const copyWidget = (store.find(copy)!.node as any).widgets[0];
    expect(copyWidget.id).not.toBe(w);
    expect(copyWidget.config.text).toBe('Hello');

    store.remove(copy);
    expect(store.find(copy)).toBeNull();
  });

  it('keeps the saved version across undo and redo', () => {
    const store = new TreeStore(tree());
    store.insertBlock(null, 0);
    store.markSaved({ ...store.tree, tree_version: 4 });
    store.undo();
    expect(store.version).toBe(4);
    store.redo();
    expect(store.version).toBe(4);
  });

  it('copies the objects it is given', () => {
    const store = new TreeStore(tree());
    const config = { text: 'Hi' };
    const block = store.insertBlock(null, 0);
    const id = store.insertWidget(block, 0, 'heading', config);
    config.text = 'Changed outside';
    expect((store.find(id)!.node as any).config.text).toBe('Hi');
  });

  it('tracks dirty state and undo/redo', () => {
    const store = new TreeStore(tree());
    const events: number[] = [];
    store.subscribe((t) => events.push(t.blocks.length));
    expect(store.dirty).toBe(false);

    const id = store.insertBlock(null, 0);
    expect(store.dirty).toBe(true);
    store.undo();
    expect(store.tree.blocks).toEqual([]);
    expect(store.dirty).toBe(false);
    store.redo();
    expect(store.find(id)).not.toBeNull();
    expect(events).toEqual([1, 0, 1]);

    store.markSaved({ ...store.tree, tree_version: 4 });
    expect(store.dirty).toBe(false);
    expect(store.version).toBe(4);
    expect(store.canUndo).toBe(true);
    store.reset(tree());
    expect(store.canUndo).toBe(false);
  });
});

describe('ulid', () => {
  it('is uppercase Crockford base32, time ordered and monotonic', () => {
    const ids = Array.from({ length: 50 }, () => ulid(1700000000000));
    expect(ids.every(isUlid)).toBe(true);
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(50);
    expect(ulid(1700000000001) > ulid(1700000000000)).toBe(true);
  });
});
