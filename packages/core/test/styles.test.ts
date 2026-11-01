import { describe, expect, it } from 'vitest';
import { nodeClass, treeCss, variantsCss } from '../src/index.js';

describe('styles', () => {
  it('scopes variants by node, breakpoint and state', () => {
    const css = variantsCss('01JBX', [
      { breakpoint: 'mobile', state: null, props: { gap: '8px' } },
      { breakpoint: null, state: null, props: { gap: '24px', color: { $var: 'color-primary' } } },
      { breakpoint: 'tablet', state: 'hover', props: { opacity: 0.5 } },
    ]);
    expect(css).toBe('.lpb-n-01jbx{gap:24px;color:var(--lpb-color-primary)}@media (max-width:1024px){.lpb-n-01jbx:hover{opacity:0.5}}@media (max-width:767px){.lpb-n-01jbx{gap:8px}}');
  });

  it('drops invalid properties and characters that escape a declaration', () => {
    expect(variantsCss('a', [{ breakpoint: null, state: null, props: { 'Bad Prop': 'x', color: 'red;}body{x:y' } }])).toBe('.lpb-n-a{color:redbodyx:y}');
    expect(variantsCss('a', [{ breakpoint: null, state: null, props: {} }])).toBe('');
  });

  it('never writes unknown states or unsafe ids into selectors', () => {
    const css = variantsCss('a}</style><img src=x onerror=alert(1)>', [
      { breakpoint: null, state: 'hover}</style><img src=x onerror=alert(1)><style>' as any, props: { color: 'red' } },
      { breakpoint: null, state: 'focus', props: { color: 'blue' } },
    ]);
    expect(css).toBe('.lpb-n-astyleimgsrcxonerroralert1:focus{color:blue}');
    expect(css).not.toContain('<');
  });

  it('collects the css of a whole tree', () => {
    const css = treeCss([{ id: 'B', type: 'flex', styles: [{ breakpoint: null, state: null, props: { gap: '1px' } }], children: [], widgets: [{ id: 'W', widget: 'x', schema_version: 1, config: {}, styles: [{ breakpoint: null, state: null, props: { color: 'red' } }] }] }]);
    expect(css).toBe('.lpb-n-b{gap:1px}.lpb-n-w{color:red}');
    expect(nodeClass('01JB')).toBe('lpb-n-01jb');
  });
});
