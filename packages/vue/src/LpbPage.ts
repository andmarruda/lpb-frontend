import { computed, defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component, type PropType } from 'vue';
import { DEFAULT_BREAKPOINTS, enhance, renderBlocks, treeCss, type Breakpoints, type Media, type PagePayload, type WidgetRenderer } from '@andmarruda/lpb-core';
import { renderChildren } from './vnode.js';

/**
 * Renders a page payload: blocks, built-in widgets (from @andmarruda/lpb-core) and the
 * application's widget components, with the page's scoped CSS. Application
 * components receive `config` and `instance` props.
 */
export const LpbPage = defineComponent({
  name: 'LpbPage',
  props: {
    payload: { type: Object as PropType<Pick<PagePayload, 'blocks' | 'locale' | 'dir'> | null>, default: null },
    /** Vue components by widget name: custom widgets or overrides of built-in ones. */
    components: { type: Object as PropType<Record<string, Component>>, default: () => ({}) },
    renderers: { type: Object as PropType<Record<string, WidgetRenderer>>, default: undefined },
    resolveMedia: { type: Function as PropType<(id: string | number) => Media | null>, default: undefined },
    apiBase: { type: String, default: undefined },
    breakpoints: { type: Object as PropType<Breakpoints>, default: () => DEFAULT_BREAKPOINTS },
    /** Skip the interactive behaviours (e.g. inside an editor canvas). */
    static: { type: Boolean, default: false },
  },
  setup(props, { slots }) {
    const root = ref<HTMLElement | null>(null);
    const nodes = computed(() => renderBlocks(props.payload?.blocks ?? [], { components: Object.keys(props.components), renderers: props.renderers, resolveMedia: props.resolveMedia, apiBase: props.apiBase, locale: props.payload?.locale }));
    const css = computed(() => treeCss(props.payload?.blocks ?? [], props.breakpoints));

    let cleanup = () => {};
    const run = () => { cleanup(); cleanup = props.static ? () => {} : enhance(root.value); };
    onMounted(run);
    watch(nodes, () => nextTick(run));
    onBeforeUnmount(() => cleanup());

    return () => {
      if (!props.payload) return slots.fallback?.() ?? null;
      return [
        // innerHTML: text children of <style> would be entity-escaped by the SSR
        // renderer; treeCss cannot contain markup
        css.value ? h('style', { 'data-lpb-styles': '', innerHTML: css.value }) : null,
        h('div', { ref: root, class: 'lpb-page', lang: props.payload?.locale, dir: props.payload?.dir }, renderChildren(nodes.value, (slot, key) => {
          const component = props.components[slot.instance.widget];
          return component ? h('div', { key, class: slot.className, 'data-lpb-widget': slot.instance.widget }, [h(component, { config: slot.instance.config, instance: slot.instance })]) : null;
        })),
      ];
    };
  },
});

/**
 * Page component for the Inertia flow: Lpb::inertia() renders the
 * configured component (default "Lpb/Page") with the payload as `page`.
 */
export const InertiaPage = defineComponent({
  name: 'LpbInertiaPage',
  inheritAttrs: false,
  props: { page: { type: Object as PropType<PagePayload>, required: true } },
  setup(props, { attrs }) {
    return () => h(LpbPage, { ...attrs, payload: props.page });
  },
});
