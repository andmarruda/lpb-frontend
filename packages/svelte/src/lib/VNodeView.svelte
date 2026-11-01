<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { SlotNode, VNode } from '@andmarruda/lpb-core';
  import Self from './VNodeView.svelte';
  import { isVoid, SVG_NS, toAttrs } from './attrs.js';

  let { node, slot, svg = false }: { node: VNode; slot?: Snippet<[SlotNode]>; svg?: boolean } = $props();

  const inSvg = $derived(svg || (node.kind === 'element' && node.tag === 'svg'));
  const attrs = $derived(node.kind === 'element' ? toAttrs(node.attrs) : {});
</script>

{#if node.kind === 'text'}{node.text}{:else if node.kind === 'slot'}{#if slot}{@render slot(node)}{/if}{:else if node.html !== undefined}<svelte:element this={node.tag} {...attrs}>{@html node.html}</svelte:element>{:else if isVoid(node.tag)}<svelte:element this={node.tag} {...attrs} />{:else if node.children.length === 0}<svelte:element this={node.tag} xmlns={inSvg ? SVG_NS : undefined} {...attrs}></svelte:element>{:else if inSvg}<svelte:element this={node.tag} xmlns={SVG_NS} {...attrs}>{#each node.children as child}<Self node={child} {slot} svg />{/each}</svelte:element>{:else}<svelte:element this={node.tag} {...attrs}>{#each node.children as child}<Self node={child} {slot} />{/each}</svelte:element>{/if}
