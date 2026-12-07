<script lang="ts">
  import { LivePlayer, playLive, type Block, type LiveFinale, type LiveFrame, type LiveLabels, type LiveMarker, type PagePayload } from '@andmarruda/lpb-core';
  import { untrack, type ComponentProps } from 'svelte';
  import LpbPage from './LpbPage.svelte';

  type PageProps = Omit<ComponentProps<typeof LpbPage>, 'payload' | 'fallback' | 'static'>;

  interface Props extends PageProps {
    /** Signed viewer URL of a live session (from POST editor/pages/{page}/live). */
    url?: string | null;
    /** Or a finished page to build again. */
    tree?: PagePayload | null;
    /** Narration per root block when replaying a tree. */
    narrate?: (block: Block, index: number) => string | undefined;
    /** Fixed frames are laid out at video size and scaled to fit. */
    frame?: LiveFrame;
    narration?: 'left' | 'right' | 'none';
    speed?: number;
    loop?: boolean;
    paused?: boolean;
    pollMs?: number;
    onend?: () => void;
    ontitle?: (title: string) => void;
    /** Address shown in a browser bar above the page; no bar when empty. */
    address?: string;
    /** Who builds the page, shown on the focus box (default "AI"). */
    agent?: string;
    /** Box that follows the node being changed (default true). */
    focus?: boolean;
    /** Once the session has played: 'auto' (default), 'overview', 'tour', back to the top (true) or nothing (false). */
    finale?: LiveFinale;
    /** Texts of the player's interface, for translation. Read when the player starts. */
    labels?: LiveLabels;
    /** How long a changed scene plays, in ms at speed 1 (default 3000). */
    sceneMs?: number;
    /** Tour finale speed in pixels per second (default 700). */
    tourSpeed?: number;
    /** Longest tour finale in ms (default 60000). */
    tourMaxMs?: number;
    /** Recording mode; default: `?record=1` in the page URL. */
    record?: boolean;
    /** Each operation's marker as it ends playing, for video editing. */
    onmarker?: (marker: LiveMarker) => void;
    class?: string;
  }

  let {
    url = null, tree = null, narrate, frame = 'responsive', narration = 'right', speed = 1, loop = false, paused = false,
    pollMs, onend, ontitle, address, agent, focus, finale, labels, sceneMs, tourSpeed, tourMaxMs, record, onmarker, class: className = '', ...page
  }: Props = $props();

  let host: HTMLElement | undefined = $state();
  let payload: PagePayload | null = $state.raw(null);
  let player: LivePlayer | null = $state.raw(null);

  /** A page built in front of the viewer (ADR 16), from a live session or a finished tree. */
  $effect(() => {
    const source = { url, tree, pollMs };
    if (!host) return;
    const live = untrack(() => new LivePlayer(host!, {
      onTree: (next) => { payload = next; },
      onEnd: () => onend?.(),
      onTitle: (title) => ontitle?.(title),
      speed,
      loop,
      address,
      agent,
      focus,
      finale,
      labels,
      sceneMs,
      tourSpeed,
      tourMaxMs,
      record,
      onMarker: (marker) => onmarker?.(marker),
    }));
    player = live;
    const disconnect = untrack(() => playLive(live, { ...source, narrate }));
    return () => {
      disconnect();
      live.destroy();
    };
  });

  $effect(() => player?.setSpeed(speed));
  $effect(() => player?.setLoop(loop));
  $effect(() => (paused ? player?.pause() : player?.play()));
  $effect(() => {
    void frame;
    queueMicrotask(() => player?.fit());
  });
</script>

<div bind:this={host} class="lpb-live-fit {className}">
  <div class="lpb-live" data-frame={frame} data-narration={narration === 'none' ? undefined : narration}>
    <div class="lpb-live-viewport"><LpbPage {...page} {payload} /></div>
    {#if narration !== 'none'}<aside class="lpb-live-narration" aria-live="polite"><span class="lpb-live-say"></span></aside>{/if}
  </div>
</div>
