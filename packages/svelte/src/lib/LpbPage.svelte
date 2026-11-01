<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import { DEFAULT_BREAKPOINTS, enhance, renderBlocks, treeCss, type Breakpoints, type Media, type PagePayload, type SlotNode, type WidgetRenderer } from '@andmarruda/lpb-core';
  import VNodeView from './VNodeView.svelte';

  interface Props {
    payload: Pick<PagePayload, 'blocks'> | null | undefined;
    /** Svelte components by widget name: custom widgets or overrides of built-in ones (props: config, instance). */
    components?: Record<string, Component<any>>;
    renderers?: Record<string, WidgetRenderer>;
    resolveMedia?: (id: string | number) => Media | null;
    apiBase?: string;
    breakpoints?: Breakpoints;
    /** Skip the interactive behaviours (e.g. inside an editor canvas). */
    static?: boolean;
    fallback?: Snippet;
  }

  let { payload, components = {}, renderers, resolveMedia, apiBase, breakpoints = DEFAULT_BREAKPOINTS, static: isStatic = false, fallback }: Props = $props();

  let root: HTMLElement | undefined = $state();
  const nodes = $derived(renderBlocks(payload?.blocks ?? [], { components: Object.keys(components), renderers, resolveMedia, apiBase }));
  // treeCss output cannot contain markup: values are stripped of < > and
  // selectors are built only from known states and [a-z0-9] node ids
  const style = $derived(payload ? `<style data-lpb-styles="">${treeCss(payload.blocks ?? [], breakpoints)}</style>` : '');

  $effect(() => {
    void nodes;
    if (isStatic || !root) return;
    return enhance(root);
  });
</script>

{#snippet widget(slot: SlotNode)}
  {@const Widget = components[slot.instance.widget]}
  {#if Widget}<div class={slot.className} data-lpb-widget={slot.instance.widget}><Widget config={slot.instance.config} instance={slot.instance} /></div>{/if}
{/snippet}

{#if payload}{@html style}<div bind:this={root} class="lpb-page">{#each nodes as node}<VNodeView {node} slot={widget} />{/each}</div>{:else if fallback}{@render fallback()}{/if}
