/**
 * Editor state of a working tree: commands (insert, move, update, remove,
 * duplicate), undo/redo and dirty tracking. Every editor (React, Vue,
 * Svelte, Angular) binds its UI to this store.
 */
import type { Block, BlockType, StyleVariant, WidgetInstance, WorkingTree } from './types.js';
import { ulid } from './ulid.js';

export type NodeRef = { kind: 'block'; node: Block; parent: Block | null; index: number } | { kind: 'widget'; node: WidgetInstance; parent: Block; index: number };

type Listener = (tree: WorkingTree) => void;

const HISTORY_LIMIT = 100;

export class TreeStore {
  private current: WorkingTree;
  private saved: string;
  private past: WorkingTree[] = [];
  private future: WorkingTree[] = [];
  private listeners = new Set<Listener>();

  constructor(tree: WorkingTree) {
    this.current = clone(tree);
    this.saved = JSON.stringify(this.current.blocks);
  }

  get tree(): WorkingTree {
    return this.current;
  }

  get version(): number {
    return this.current.tree_version;
  }

  get dirty(): boolean {
    return JSON.stringify(this.current.blocks) !== this.saved;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  find(id: string): NodeRef | null {
    return findIn(this.current.blocks, id, null);
  }

  insertBlock(parentId: string | null, index: number, type: BlockType = 'flex', styles: StyleVariant[] = []): string {
    const block: Block = { id: ulid(), type, styles: clone(styles), widgets: [], children: [] };
    this.change((tree) => {
      const siblings = parentId === null ? tree.blocks : blockIn(tree, parentId).children;
      siblings.splice(clampIndex(index, siblings.length), 0, block);
    });
    return block.id;
  }

  insertWidget(blockId: string, index: number, widget: string, config: Record<string, unknown> = {}, schemaVersion = 1): string {
    const instance: WidgetInstance = { id: ulid(), widget, schema_version: schemaVersion, config: clone(config), styles: [] };
    this.change((tree) => {
      const widgets = blockIn(tree, blockId).widgets;
      widgets.splice(clampIndex(index, widgets.length), 0, instance);
    });
    return instance.id;
  }

  /**
   * Move a node: blocks into a parent block (or the root, null), widgets into
   * a block. The index is the position after the node has been taken out.
   */
  move(id: string, parentId: string | null, index: number): void {
    this.change((tree) => {
      const ref = findIn(tree.blocks, id, null) ?? missing(id);
      if (ref.kind === 'widget') {
        if (parentId === null) throw new Error('Widgets must be inside a block.');
        ref.parent.widgets.splice(ref.index, 1);
        const widgets = blockIn(tree, parentId).widgets;
        widgets.splice(clampIndex(index, widgets.length), 0, ref.node);
        return;
      }
      if (parentId !== null && (parentId === id || findIn(ref.node.children, parentId, null))) {
        throw new Error('A block cannot be moved inside itself.');
      }
      (ref.parent ? ref.parent.children : tree.blocks).splice(ref.index, 1);
      const siblings = parentId === null ? tree.blocks : blockIn(tree, parentId).children;
      siblings.splice(clampIndex(index, siblings.length), 0, ref.node);
    });
  }

  update(id: string, patch: { config?: Record<string, unknown>; styles?: StyleVariant[]; type?: BlockType }): void {
    this.change((tree) => {
      const ref = findIn(tree.blocks, id, null) ?? missing(id);
      if (patch.styles) ref.node.styles = clone(patch.styles);
      if (ref.kind === 'widget' && patch.config) ref.node.config = clone(patch.config);
      if (ref.kind === 'block' && patch.type) ref.node.type = patch.type;
    });
  }

  remove(id: string): void {
    this.change((tree) => {
      const ref = findIn(tree.blocks, id, null) ?? missing(id);
      if (ref.kind === 'widget') ref.parent.widgets.splice(ref.index, 1);
      else (ref.parent ? ref.parent.children : tree.blocks).splice(ref.index, 1);
    });
  }

  /** Copy a node (with new ids) right after it; returns the copy's id. */
  duplicate(id: string): string {
    let copyId = '';
    this.change((tree) => {
      const ref = findIn(tree.blocks, id, null) ?? missing(id);
      if (ref.kind === 'widget') {
        const copy = { ...clone(ref.node), id: ulid() };
        copyId = copy.id;
        ref.parent.widgets.splice(ref.index + 1, 0, copy);
      } else {
        const copy = withNewIds(ref.node);
        copyId = copy.id;
        (ref.parent ? ref.parent.children : tree.blocks).splice(ref.index + 1, 0, copy);
      }
    });
    return copyId;
  }

  undo(): void {
    const previous = this.past.pop();
    if (!previous) return;
    this.future.push(this.current);
    this.current = previous;
    this.emit();
  }

  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.current);
    this.current = next;
    this.emit();
  }

  /** After a successful save: adopt the stored tree; history is kept. */
  markSaved(tree: WorkingTree): void {
    this.current = clone(tree);
    this.saved = JSON.stringify(this.current.blocks);
    // Undo/redo restore content, not the server's version: the next save
    // must send the version just stored, or it would conflict with itself
    for (const snapshot of [...this.past, ...this.future]) snapshot.tree_version = this.current.tree_version;
    this.emit();
  }

  /** Replace the tree (e.g. after a conflict reload); history is cleared. */
  reset(tree: WorkingTree): void {
    this.past = [];
    this.future = [];
    this.markSaved(tree);
  }

  private change(mutate: (tree: WorkingTree) => void): void {
    const next = clone(this.current);
    mutate(next);
    this.past.push(this.current);
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
    this.current = next;
    this.emit();
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener(this.current));
  }
}

function findIn(blocks: Block[], id: string, parent: Block | null): NodeRef | null {
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    if (block.id === id) return { kind: 'block', node: block, parent, index };
    const widgetIndex = block.widgets.findIndex((w) => w.id === id);
    if (widgetIndex !== -1) return { kind: 'widget', node: block.widgets[widgetIndex], parent: block, index: widgetIndex };
    const found = findIn(block.children, id, block);
    if (found) return found;
  }
  return null;
}

function blockIn(tree: WorkingTree, id: string): Block {
  const ref = findIn(tree.blocks, id, null);
  if (!ref || ref.kind !== 'block') throw new Error(`Block ${id} not found.`);
  return ref.node;
}

function withNewIds(block: Block): Block {
  return {
    ...clone(block),
    id: ulid(),
    widgets: block.widgets.map((w) => ({ ...clone(w), id: ulid() })),
    children: block.children.map(withNewIds),
  };
}

function missing(id: string): never {
  throw new Error(`Node ${id} not found.`);
}

function clampIndex(index: number, length: number): number {
  return Math.max(0, Math.min(length, Math.floor(index)));
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
