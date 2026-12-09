import { useEffect, useMemo, useRef, type ComponentType, type ReactNode } from 'react';
import { DEFAULT_BREAKPOINTS, enhance, renderBlocks, treeCss, type Breakpoints, type Media, type PagePayload, type WidgetInstance, type WidgetRenderer } from '@andmarruda/lpb-core';
import { renderVNode } from './vnode.js';

export interface WidgetComponentProps<C = Record<string, any>> {
  config: C;
  instance: WidgetInstance<C>;
}

export interface LpbPageProps {
  payload: Pick<PagePayload, 'blocks' | 'locale' | 'dir'> | null | undefined;
  /** React components by widget name: custom widgets or overrides of built-in ones. */
  components?: Record<string, ComponentType<WidgetComponentProps<any>>>;
  /** Extra core renderers by widget name. */
  renderers?: Record<string, WidgetRenderer>;
  /** Resolves media references (editor previews of working trees). */
  resolveMedia?: (id: string | number) => Media | null;
  /** Base URL of the delivery API, for nav-menu (default /lpb/api). */
  apiBase?: string;
  breakpoints?: Breakpoints;
  /** Skip the interactive behaviours (e.g. inside an editor canvas). */
  static?: boolean;
  className?: string;
  /** Rendered when there is no payload. */
  fallback?: ReactNode;
}

/**
 * Renders a page payload: blocks, built-in widgets (from @andmarruda/lpb-core) and the
 * application's widget components, with the page's scoped CSS.
 */
export function LpbPage({ payload, components = {}, renderers, resolveMedia, apiBase, breakpoints = DEFAULT_BREAKPOINTS, static: isStatic = false, className, fallback = null }: LpbPageProps) {
  const root = useRef<HTMLDivElement>(null);
  const names = Object.keys(components);
  const blocks = payload?.blocks;

  // Renderers and resolveMedia are often passed inline: keep the latest in refs
  // so a parent re-render does not rebuild the page and restart its behaviours
  const latest = useRef({ renderers, resolveMedia });
  latest.current = { renderers, resolveMedia };
  const rendererNames = Object.keys(renderers ?? {}).join(',');
  const nodes = useMemo(
    () => renderBlocks(blocks ?? [], { components: names, renderers: latest.current.renderers, resolveMedia: latest.current.resolveMedia, apiBase, locale: payload?.locale }),
    [blocks, names.join(','), rendererNames, apiBase, payload?.locale],
  );
  const css = useMemo(() => treeCss(blocks ?? [], breakpoints), [blocks, breakpoints]);

  useEffect(() => (isStatic ? undefined : enhance(root.current)), [nodes, isStatic]);

  if (!payload) return <>{fallback}</>;

  return (
    <>
      {css ? <style data-lpb-styles="">{css}</style> : null}
      <div ref={root} className={className ? `lpb-page ${className}` : 'lpb-page'} lang={payload.locale} dir={payload.dir}>
        {renderVNode(nodes, (slot, key) => {
          const Component = components[slot.instance.widget];
          return Component ? (
            <div key={key} className={slot.className} data-lpb-widget={slot.instance.widget}>
              <Component config={slot.instance.config} instance={slot.instance} />
            </div>
          ) : null;
        })}
      </div>
    </>
  );
}
