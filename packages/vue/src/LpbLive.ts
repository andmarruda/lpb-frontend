import { defineComponent, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from 'vue';
import { LivePlayer, playLive, type Block, type LiveFrame, type LiveFinale, type LiveLabels, type PagePayload } from '@andmarruda/lpb-core';
import { LpbPage } from './LpbPage.js';

/**
 * A page built in front of the viewer (ADR 16): follows a live session
 * (`url`), or replays a finished `tree`, animating every change on the real
 * page. Other attributes (components, renderers, apiBase, …) go to LpbPage.
 */
export const LpbLive = defineComponent({
  name: 'LpbLive',
  inheritAttrs: false,
  props: {
    /** Signed viewer URL of a live session (from POST editor/pages/{page}/live). */
    url: { type: String, default: null },
    /** Or a finished page to build again. */
    tree: { type: Object as PropType<PagePayload | null>, default: null },
    /** Narration per root block when replaying a tree. */
    narrate: { type: Function as PropType<(block: Block, index: number) => string | undefined>, default: undefined },
    /** Fixed frames are laid out at video size and scaled to fit. */
    frame: { type: String as PropType<LiveFrame>, default: 'responsive' },
    narration: { type: String as PropType<'left' | 'right' | 'none'>, default: 'right' },
    speed: { type: Number, default: 1 },
    loop: { type: Boolean, default: false },
    paused: { type: Boolean, default: false },
    pollMs: { type: Number, default: undefined },
    /** Address shown in a browser bar above the page; no bar when empty. */
    address: { type: String, default: undefined },
    /** Who builds the page, shown on the focus box (default "AI"). */
    agent: { type: String, default: undefined },
    /** Box that follows the node being changed. */
    focus: { type: Boolean, default: true },
    /** Once the session has played: 'auto', 'overview', 'tour', back to the top (true) or nothing (false). */
    finale: { type: [Boolean, String] as PropType<LiveFinale>, default: 'auto' },
    /** Texts of the player's interface, for translation. Read when the player starts. */
    labels: { type: Object as PropType<LiveLabels>, default: undefined },
    /** How long a changed scene plays, in ms at speed 1 (default 3000). */
    sceneMs: { type: Number, default: undefined },
    /** Tour finale speed in pixels per second (default 700). */
    tourSpeed: { type: Number, default: undefined },
    /** Longest tour finale in ms (default 60000). */
    tourMaxMs: { type: Number, default: undefined },
    /** Recording mode; default: `?record=1` in the page URL. */
    record: { type: Boolean, default: undefined },
  },
  emits: ['end', 'title', 'marker'],
  setup(props, { attrs, emit }) {
    const host = ref<HTMLElement | null>(null);
    const payload = shallowRef<PagePayload | null>(null);
    let player: LivePlayer | null = null;
    let disconnect = () => {};

    const connect = () => {
      disconnect();
      player?.destroy();
      player = new LivePlayer(host.value!, {
        onTree: (tree) => { payload.value = tree; },
        onEnd: () => emit('end'),
        onTitle: (title) => emit('title', title),
        speed: props.speed,
        loop: props.loop,
        address: props.address,
        agent: props.agent,
        focus: props.focus,
        finale: props.finale,
        labels: props.labels,
        sceneMs: props.sceneMs,
        tourSpeed: props.tourSpeed,
        tourMaxMs: props.tourMaxMs,
        record: props.record,
        onMarker: (marker) => emit('marker', marker),
      });
      if (props.paused) player.pause();
      disconnect = playLive(player, { url: props.url, tree: props.tree, narrate: props.narrate, pollMs: props.pollMs });
    };

    onMounted(connect);
    watch(() => [props.url, props.tree, props.pollMs], connect);
    watch(() => props.speed, (speed) => player?.setSpeed(speed));
    watch(() => props.loop, (loop) => player?.setLoop(loop));
    watch(() => props.paused, (paused) => (paused ? player?.pause() : player?.play()));
    watch(() => props.frame, () => setTimeout(() => player?.fit()));
    onBeforeUnmount(() => {
      disconnect();
      player?.destroy();
    });

    return () => {
      const { class: className, ...page } = attrs;
      return h('div', { ref: host, class: ['lpb-live-fit', className] }, [
        h('div', { class: 'lpb-live', 'data-frame': props.frame, 'data-narration': props.narration === 'none' ? undefined : props.narration }, [
          h('div', { class: 'lpb-live-viewport' }, [h(LpbPage, { ...page, payload: payload.value })]),
          props.narration === 'none' ? null : h('aside', { class: 'lpb-live-narration', 'aria-live': 'polite' }, [h('span', { class: 'lpb-live-say' })]),
        ]),
      ]);
    };
  },
});
