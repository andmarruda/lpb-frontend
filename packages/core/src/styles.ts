/**
 * Style variants to scoped CSS: one class per node (lpb-n-{id}), media
 * queries per breakpoint (max-width), state selectors and design tokens as
 * CSS variables (var(--lpb-{token})).
 */
import { DEFAULT_BREAKPOINTS, type Block, type Breakpoints, type CssValue, type StyleVariant } from './types.js';
import { scrollytellingCss } from './widgets/scrollytelling.js';
import { sceneCss } from './widgets/scene.js';

/** Scoped class of a node; only [a-z0-9] survive, so ids cannot alter a selector. */
export function nodeClass(id: string): string {
  return `lpb-n-${String(id).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
}

const STATES = new Set(['hover', 'focus', 'active']);

export function cssValue(value: CssValue): string {
  if (typeof value === 'object' && value !== null && '$var' in value) return `var(--lpb-${value.$var})`;
  return String(value);
}

/** CSS of one node's variants. */
export function variantsCss(id: string, variants: StyleVariant[], breakpoints: Breakpoints = DEFAULT_BREAKPOINTS): string {
  const selector = `.${nodeClass(id)}`;
  const rules: Array<{ width: number | null; css: string }> = [];

  for (const variant of variants) {
    const declarations = Object.entries(variant.props ?? {})
      // Custom properties (--name, ADR 26: the variables a widget reads) keep their case; other properties are lowercase
      .filter(([property]) => /^(?:--[A-Za-z_][A-Za-z0-9_-]*|-?[a-z][a-z0-9-]*)$/.test(property))
      .map(([property, value]) => `${property}:${sanitizeValue(cssValue(value))}`)
      .join(';');
    if (declarations === '') continue;

    // Unknown states are dropped: they would otherwise be written into the selector
    if (variant.state && !STATES.has(variant.state)) continue;
    const state = variant.state ? `:${variant.state}` : '';
    const width = variant.breakpoint ? (breakpoints[variant.breakpoint] ?? null) : null;
    if (width !== null && !Number.isFinite(Number(width))) continue;
    rules.push({ width, css: `${selector}${state}{${declarations}}` });
  }

  // Base rules first, then narrower breakpoints last so they win
  rules.sort((a, b) => (a.width === null ? -1 : b.width === null ? 1 : b.width - a.width));
  return rules.map(({ width, css }) => (width === null ? css : `@media (max-width:${width}px){${css}}`)).join('');
}

/** CSS of every block and widget of a tree, including widget CSS that depends on breakpoints. */
export function treeCss(blocks: Block[], breakpoints: Breakpoints = DEFAULT_BREAKPOINTS): string {
  let css = '';
  for (const block of blocks) {
    css += variantsCss(block.id, block.styles ?? [], breakpoints);
    for (const widget of block.widgets ?? []) {
      css += variantsCss(widget.id, widget.styles ?? [], breakpoints);
      // Per-step image placement of scrollytelling widgets depends on breakpoints (ADR 14)
      if (widget.widget === 'scrollytelling') css += scrollytellingCss(`.${nodeClass(widget.id)}`, widget.config, breakpoints);
      // Layer placement of scene widgets, likewise (ADR 15)
      else if (widget.widget === 'scene') css += sceneCss(`.${nodeClass(widget.id)}`, widget.config, breakpoints);
    }
    css += treeCss(block.children ?? [], breakpoints);
  }
  return css;
}

// Values are validated by Laravel; this guards stylesheets built from unvalidated trees too
function sanitizeValue(value: string): string {
  return value.replace(/[;{}<>\\]|\/\*/g, '');
}
