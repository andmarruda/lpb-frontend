import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCROLLY_GOTO_EVENT, SCROLLY_STEP_EVENT, colorValue, enhance, renderToString, renderWidget, scrollytellingCss, treeCss } from '../src/index.js';
import { instance, media, payload } from './helpers.js';

const steps = (n: number, extra: (i: number) => Record<string, unknown> = () => ({})) =>
  Array.from({ length: n }, (_, i) => ({ image: { $media: i + 1 }, text: `<p>Step ${i + 1}</p>`, ...extra(i) }));

const render = (config: Record<string, unknown>) =>
  renderToString(renderWidget(instance('scrollytelling', config), { resolveMedia: media }));

function mount(config: Record<string, unknown>): HTMLElement {
  document.body.innerHTML = `<div class="lpb-page">${render(config)}</div>`;
  return document.querySelector<HTMLElement>('.lpb-scrolly')!;
}

afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });

describe('scrollytelling widget', () => {
  it('renders every step as an image and its text, the first one active', () => {
    const html = render({ steps: steps(3), background_color: '#0f172a', transition_duration: 250 });
    expect(html).toContain('class="lpb-scrolly lpb-scrolly--vertical lpb-scrolly--side lpb-scrolly--text-start lpb-scrolly--fade" data-lpb="scrolly" data-direction="vertical" style="--lpb-scrolly-steps:3;--lpb-scrolly-duration:250ms;--lpb-scrolly-bg:#0f172a"');
    expect(html.match(/class="lpb-scrolly__step/g)).toHaveLength(3);
    expect(html).toContain('<div class="lpb-scrolly__step is-active" data-step="0" style="--lpb-scrolly-row:1">');
    expect(html).toContain('<img src="https://cdn.example/1.jpg" alt="Image 1" loading="lazy" decoding="async">');
    expect(html).toContain('<img src="https://cdn.example/2.jpg" alt="Image 2" loading="lazy" decoding="async">');
    expect(html).toContain('<div class="lpb-scrolly__text lpb-rich-text"><p>Step 1</p></div>');
    expect(html).not.toContain('lpb-scrolly__progress');
  });

  it('renders options, dimensions and the progress bar', () => {
    const resolveMedia = (id: string | number) => ({ ...media(id), meta: { alt: '', width: 800, height: 600 } });
    const html = renderToString(renderWidget(instance('scrollytelling', {
      steps: steps(2), direction: 'horizontal', layout: 'overlay', text_side: 'end', transition: 'none', progress: true,
    }), { resolveMedia }));
    expect(html).toContain('lpb-scrolly--horizontal lpb-scrolly--overlay lpb-scrolly--text-end lpb-scrolly--none');
    expect(html).toContain('<div class="lpb-scrolly__progress" aria-hidden="true"><span class="lpb-scrolly__bar"></span></div>');
    expect(html).toContain('alt="" width="800" height="600"');
  });

  it('refuses unknown options, unsafe colours and non-image media', () => {
    const html = render({
      direction: 'diagonal', transition_duration: 99999,
      steps: [
        { image: { $media: 1 }, background_color: 'red;position:fixed', text: '<p onclick="x()">Hi<script>x</script></p>' },
        { image: { id: 2, url: 'https://cdn.example/v.mp4', mime_type: 'video/mp4', meta: {} }, background_color: { $var: 'Bad Token' } },
        { image: { id: 3, url: 'javascript:alert(1)', mime_type: 'image/png', meta: {} } },
      ],
    });
    expect(html).toContain('lpb-scrolly--vertical');
    expect(html).toContain('--lpb-scrolly-duration:3000ms');
    expect(html).not.toContain('position:fixed');
    expect(html).not.toContain('Bad Token');
    expect(html).not.toContain('v.mp4');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('<p>Hi</p>');
    expect(render({ steps: [] })).toMatch(/data-lpb-widget="scrollytelling"><\/div>$/);
  });

  it('accepts CSS colours and design tokens', () => {
    expect(colorValue('#fff')).toBe('#fff');
    expect(colorValue('rgb(0 0 0 / 50%)')).toBe('rgb(0 0 0 / 50%)');
    expect(colorValue({ $var: 'color-primary' })).toBe('var(--lpb-color-primary)');
    for (const unsafe of ['red;x', 'red}', 'url("x")', 'a/*b*/', '', 12, null, { $var: 'A B' }]) expect(colorValue(unsafe)).toBeUndefined();
    expect(render({ steps: steps(2, (i) => (i === 1 ? { background_color: { $var: 'color-surface' } } : {})) }))
      .toContain('style="--lpb-scrolly-row:2;--lpb-scrolly-step-bg:var(--lpb-color-surface)"');
  });
});

describe('scrollytelling placement css', () => {
  it('places each step image per breakpoint, narrower breakpoints last', () => {
    const css = scrollytellingCss('.x', {
      steps: [
        { placements: [{ breakpoint: 'mobile', anchor: 'bottom', width: '100%' }, { anchor: 'top-left', offset_x: '10', offset_y: '-5%', width: '50%' }] },
        { placements: [{ breakpoint: 'tablet', anchor: 'right', fit: 'cover' }] },
      ],
    }, { desktop: null, tablet: 1024, mobile: 767 });

    expect(css).toBe(
      '.x .lpb-scrolly__step[data-step="0"]{--lpb-scrolly-ax:0%;--lpb-scrolly-ay:0%;--lpb-scrolly-ox:10px;--lpb-scrolly-oy:-5%;--lpb-scrolly-w:50%;--lpb-scrolly-h:auto;--lpb-scrolly-fit:contain;--lpb-scrolly-pos:0% 0%}'
      + '@media (max-width:1024px){.x .lpb-scrolly__step[data-step="1"]{--lpb-scrolly-ax:100%;--lpb-scrolly-ay:50%;--lpb-scrolly-ox:0px;--lpb-scrolly-oy:0px;--lpb-scrolly-w:100%;--lpb-scrolly-h:100%;--lpb-scrolly-fit:cover;--lpb-scrolly-pos:100% 50%}}'
      + '@media (max-width:767px){.x .lpb-scrolly__step[data-step="0"]{--lpb-scrolly-ax:50%;--lpb-scrolly-ay:100%;--lpb-scrolly-ox:0px;--lpb-scrolly-oy:0px;--lpb-scrolly-w:100%;--lpb-scrolly-h:auto;--lpb-scrolly-fit:contain;--lpb-scrolly-pos:50% 100%}}',
    );
  });

  it('drops unknown breakpoints and falls back on invalid lengths', () => {
    const css = scrollytellingCss('.x', { steps: [{ placements: [{ breakpoint: 'watch' }, { breakpoint: 'desktop', anchor: 'nowhere', width: 'calc(1px);}', offset_x: '1em' }] }] }, { desktop: null, mobile: 767 });
    expect(css).toBe('.x .lpb-scrolly__step[data-step="0"]{--lpb-scrolly-ax:50%;--lpb-scrolly-ay:50%;--lpb-scrolly-ox:0px;--lpb-scrolly-oy:0px;--lpb-scrolly-w:80%;--lpb-scrolly-h:auto;--lpb-scrolly-fit:contain;--lpb-scrolly-pos:50% 50%}');
    expect(scrollytellingCss('.x', undefined, {})).toBe('');
  });

  it('is part of the tree css', () => {
    const widget = instance('scrollytelling', { steps: [{ placements: [{ anchor: 'top' }] }] });
    const css = treeCss(payload([{ id: 'B1', type: 'flex', styles: [], widgets: [widget], children: [] }]).blocks);
    expect(css).toContain(`.lpb-n-${widget.id.toLowerCase()} .lpb-scrolly__step[data-step="0"]{--lpb-scrolly-ax:50%;--lpb-scrolly-ay:0%`);
  });
});

describe('scrollytelling behaviour', () => {
  it('activates the step whose text crosses the middle of the viewport (vertical)', () => {
    const observers: Array<{ callback: IntersectionObserverCallback; targets: Element[]; options?: IntersectionObserverInit }> = [];
    vi.stubGlobal('IntersectionObserver', class {
      targets: Element[] = [];
      constructor(public callback: IntersectionObserverCallback, public options?: IntersectionObserverInit) { observers.push(this as any); }
      observe(target: Element) { this.targets.push(target); }
      disconnect() { this.targets = []; }
    });
    const root = mount({ steps: steps(3, (i) => (i === 1 ? { background_color: '#123456' } : {})) });
    const changes: number[] = [];
    root.addEventListener(SCROLLY_STEP_EVENT, (e) => changes.push((e as CustomEvent).detail.step));

    const cleanup = enhance(root.parentElement);
    expect(root.dataset.lpbMode).toBe('vertical');
    const middle = observers.find((o) => o.options?.rootMargin === '-50% 0px -50% 0px')!;
    expect(middle.targets).toHaveLength(3);

    middle.callback([{ target: middle.targets[1], isIntersecting: true } as any], middle as any);
    const stepEls = root.querySelectorAll('.lpb-scrolly__step');
    expect([...stepEls].map((s) => s.classList.contains('is-active'))).toEqual([false, true, false]);
    expect(root.style.getPropertyValue('--lpb-scrolly-current-bg')).toBe('#123456');
    expect(stepEls[2].querySelector('img')!.getAttribute('loading')).toBe('eager');
    expect(changes).toEqual([0, 1]);

    cleanup();
    expect(root.dataset.lpbMode).toBeUndefined();
    expect(root.style.getPropertyValue('--lpb-scrolly-current-bg')).toBe('');
    expect(stepEls[0].classList.contains('is-active')).toBe(true);
  });

  it('moves through steps with scroll progress (horizontal) and goes to a step on request', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    // Runs frames at once; 0 so the next scroll schedules a new frame
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { fn(0); return 0; });
    const root = mount({ direction: 'horizontal', steps: steps(3) });
    let top = 0;
    root.getBoundingClientRect = () => ({ top, height: 3000, bottom: top + 3000, left: 0, right: 0, width: 0, x: 0, y: top, toJSON() {} });
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });

    enhance(root.parentElement);
    expect(root.dataset.lpbMode).toBe('horizontal');

    top = -1000; // half way through the 2000px pinned range
    window.dispatchEvent(new Event('scroll'));
    expect(root.style.getPropertyValue('--lpb-scrolly-progress')).toBe('0.5000');
    expect(root.querySelector('.is-active')!.getAttribute('data-step')).toBe('1');

    top = 0;
    root.dispatchEvent(new CustomEvent(SCROLLY_GOTO_EVENT, { detail: { step: 2 } }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 2000 });
    expect(root.querySelector('.is-active')!.getAttribute('data-step')).toBe('2');
  });

  it('falls back to vertical when motion is reduced', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    const root = mount({ direction: 'horizontal', steps: steps(2) });
    enhance(root.parentElement);
    expect(root.dataset.lpbMode).toBe('vertical');
  });
});
