/**
 * Progressive enhancement of rendered widgets, in plain DOM code shared by
 * every framework: frameworks call enhance(root) after mounting (and its
 * cleanup on unmount). Widgets render meaningful HTML without it.
 */
import { formatNumber } from './widgets/basic.js';
import { safeUrl } from './sanitize.js';
import { escapeHtml } from './vnode.js';

type Cleanup = () => void;
type Behavior = (element: HTMLElement) => Cleanup | void;

const behaviors: Record<string, Behavior> = {
  tabs: tabsBehavior,
  accordion: accordionBehavior,
  carousel: carouselBehavior,
  countdown: countdownBehavior,
  counter: counterBehavior,
  dismiss: dismissBehavior,
  rotate: rotateBehavior,
  share: shareBehavior,
  toc: tocBehavior,
  lightbox: lightboxBehavior,
  form: formBehavior,
  'nav-menu': navMenuBehavior,
  playlist: playlistBehavior,
  reading: readingBehavior,
  'off-canvas': offCanvasBehavior,
};

/** Registers a behaviour for elements with data-lpb="{name}". */
export function registerBehavior(name: string, behavior: Behavior): void {
  behaviors[name] = behavior;
}

export function enhance(root: ParentNode | null | undefined): Cleanup {
  if (!root || typeof window === 'undefined') return () => {};
  const cleanups: Cleanup[] = [];
  root.querySelectorAll<HTMLElement>('[data-lpb]').forEach((element) => {
    if (element.dataset.lpbEnhanced) return;
    const behavior = behaviors[element.dataset.lpb ?? ''];
    if (!behavior) return;
    element.dataset.lpbEnhanced = '1';
    const cleanup = behavior(element);
    cleanups.push(() => {
      cleanup?.();
      delete element.dataset.lpbEnhanced;
    });
  });
  return () => cleanups.splice(0).forEach((cleanup) => cleanup());
}

function on<K extends keyof HTMLElementEventMap>(target: EventTarget, type: K | string, listener: (event: any) => void, cleanups: Cleanup[]): void {
  target.addEventListener(type, listener);
  cleanups.push(() => target.removeEventListener(type, listener));
}

function tabsBehavior(element: HTMLElement): Cleanup {
  const tabs = Array.from(element.querySelectorAll<HTMLElement>(':scope > .lpb-tabs__list > [role="tab"]'));
  const panels = Array.from(element.querySelectorAll<HTMLElement>(':scope > [role="tabpanel"]'));
  const cleanups: Cleanup[] = [];
  const select = (index: number, focus = false) => {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', i === index ? 'true' : 'false');
      tab.tabIndex = i === index ? 0 : -1;
      if (panels[i]) panels[i].hidden = i !== index;
    });
    if (focus) tabs[index]?.focus();
  };
  tabs.forEach((tab, i) => {
    on(tab, 'click', () => select(i), cleanups);
    on(tab, 'keydown', (event: KeyboardEvent) => {
      const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      if (event.key in keys) select((i + keys[event.key] + tabs.length) % tabs.length, true);
      else if (event.key === 'Home') select(0, true);
      else if (event.key === 'End') select(tabs.length - 1, true);
      else return;
      event.preventDefault();
    }, cleanups);
  });
  return () => cleanups.forEach((c) => c());
}

function accordionBehavior(element: HTMLElement): Cleanup {
  const items = Array.from(element.querySelectorAll<HTMLDetailsElement>(':scope > details'));
  const cleanups: Cleanup[] = [];
  items.forEach((item) => on(item, 'toggle', () => {
    if (item.open) items.forEach((other) => { if (other !== item) other.open = false; });
  }, cleanups));
  return () => cleanups.forEach((c) => c());
}

function carouselBehavior(element: HTMLElement): Cleanup {
  const track = element.querySelector<HTMLElement>('.lpb-carousel__track');
  if (!track) return () => {};
  const slides = Array.from(track.children) as HTMLElement[];
  const dots = Array.from(element.querySelectorAll<HTMLElement>('[data-lpb-goto]'));
  const cleanups: Cleanup[] = [];
  const perView = () => Math.max(1, Math.round(track.clientWidth / (slides[0]?.clientWidth || track.clientWidth || 1)));
  const current = () => Math.round(track.scrollLeft / (slides[0]?.clientWidth || 1));
  const goTo = (index: number) => {
    const max = Math.max(0, slides.length - perView());
    const target = index > max ? 0 : index < 0 ? max : index;
    track.scrollTo({ left: (slides[target]?.offsetLeft ?? 0) - (slides[0]?.offsetLeft ?? 0), behavior: 'smooth' });
    mark(target);
  };
  const mark = (index: number) => dots.forEach((dot, i) => (i === index ? dot.setAttribute('aria-current', 'true') : dot.removeAttribute('aria-current')));

  element.querySelector('[data-lpb-prev]') && on(element.querySelector('[data-lpb-prev]')!, 'click', () => goTo(current() - 1), cleanups);
  element.querySelector('[data-lpb-next]') && on(element.querySelector('[data-lpb-next]')!, 'click', () => goTo(current() + 1), cleanups);
  dots.forEach((dot) => on(dot, 'click', () => goTo(Number(dot.dataset.lpbGoto)), cleanups));
  on(track, 'scroll', () => mark(current()), cleanups);

  if (element.dataset.autoplay === '1' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    let paused = false;
    const timer = window.setInterval(() => !paused && goTo(current() + 1), Math.max(1000, Number(element.dataset.interval) || 5000));
    on(element, 'mouseenter', () => (paused = true), cleanups);
    on(element, 'mouseleave', () => (paused = false), cleanups);
    on(element, 'focusin', () => (paused = true), cleanups);
    on(element, 'focusout', () => (paused = false), cleanups);
    cleanups.push(() => window.clearInterval(timer));
  }
  return () => cleanups.forEach((c) => c());
}

function countdownBehavior(element: HTMLElement): Cleanup {
  const due = Date.parse(element.dataset.due ?? '');
  const values: Record<string, HTMLElement | undefined> = Object.fromEntries(Array.from(element.querySelectorAll<HTMLElement>('[data-unit]')).map((el) => [el.dataset.unit ?? '', el]));
  const expired = element.querySelector<HTMLElement>('.lpb-countdown__expired');
  const units = element.querySelector<HTMLElement>('.lpb-countdown__units');
  const tick = () => {
    let left = Math.max(0, Math.floor(((Number.isNaN(due) ? Date.now() : due) - Date.now()) / 1000));
    if (left === 0) {
      if (expired && expired.textContent) { expired.hidden = false; if (units) units.hidden = true; }
      Object.values(values).forEach((el) => el && (el.textContent = '00'));
      return false;
    }
    const parts: Record<string, number> = {};
    if (values.days) { parts.days = Math.floor(left / 86400); left %= 86400; }
    if (values.hours) { parts.hours = Math.floor(left / 3600); left %= 3600; }
    if (values.minutes) { parts.minutes = Math.floor(left / 60); left %= 60; }
    if (values.seconds) parts.seconds = left;
    for (const [unit, value] of Object.entries(parts)) if (values[unit]) values[unit]!.textContent = String(value).padStart(2, '0');
    return true;
  };
  if (!tick()) return () => {};
  const timer = window.setInterval(() => { if (!tick()) window.clearInterval(timer); }, 1000);
  return () => window.clearInterval(timer);
}

function counterBehavior(element: HTMLElement): Cleanup {
  const value = element.querySelector<HTMLElement>('[data-lpb-value]');
  const start = Number(element.dataset.start) || 0;
  const end = Number(element.dataset.end) || 0;
  const duration = Math.max(0, Number(element.dataset.duration) || 0);
  const separator = element.dataset.separator !== '0';
  if (!value || duration === 0 || typeof IntersectionObserver === 'undefined') return () => {};

  let frame = 0;
  value.textContent = formatNumber(start, separator);
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    const began = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - began) / duration);
      const eased = 1 - (1 - progress) ** 3;
      const current = start + (end - start) * eased;
      value.textContent = formatNumber(progress === 1 ? end : Number.isInteger(end) ? Math.round(current) : current, separator);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  });
  observer.observe(element);
  return () => { observer.disconnect(); cancelAnimationFrame(frame); value.textContent = formatNumber(end, separator); };
}

function dismissBehavior(element: HTMLElement): Cleanup {
  const cleanups: Cleanup[] = [];
  const button = element.querySelector('[data-lpb-dismiss]');
  if (button) on(button, 'click', () => (element.hidden = true), cleanups);
  return () => cleanups.forEach((c) => c());
}

function rotateBehavior(element: HTMLElement): Cleanup {
  const words = Array.from(element.querySelectorAll<HTMLElement>('.lpb-animated-headline__word'));
  if (words.length < 2 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return () => {};
  let index = 0;
  const timer = window.setInterval(() => {
    words[index].classList.remove('is-active');
    index = (index + 1) % words.length;
    words[index].classList.add('is-active');
  }, 2500);
  return () => window.clearInterval(timer);
}

function shareBehavior(element: HTMLElement): void {
  const url = encodeURIComponent(window.location.href);
  const title = encodeURIComponent(document.title);
  element.querySelectorAll<HTMLAnchorElement>('[data-share]').forEach((link) => {
    link.href = (link.dataset.share ?? '').replace('{url}', url).replace('{title}', title);
  });
}

function tocBehavior(element: HTMLElement): void {
  const list = element.querySelector<HTMLElement>('[data-lpb-toc-list]');
  const levels = (element.dataset.levels || 'h2,h3').split(',').filter((l) => /^h[1-6]$/.test(l));
  const scope = element.closest('.lpb-page') ?? document.body;
  if (!list || levels.length === 0) return;
  const used = new Set<string>();
  const items = Array.from(scope.querySelectorAll<HTMLElement>(levels.join(','))).filter((heading) => !element.contains(heading));
  list.innerHTML = items.map((heading) => {
    if (!heading.id) {
      const base = (heading.textContent ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
      let id = base;
      for (let n = 2; used.has(id) || document.getElementById(id); n++) id = `${base}-${n}`;
      heading.id = id;
    }
    used.add(heading.id);
    return `<li class="lpb-toc__item lpb-toc__item--${heading.tagName.toLowerCase()}"><a href="#${encodeURIComponent(heading.id)}">${escapeHtml(heading.textContent ?? '')}</a></li>`;
  }).join('');
}

function lightboxBehavior(element: HTMLElement): Cleanup {
  const cleanups: Cleanup[] = [];
  let openDialog: HTMLDialogElement | null = null;
  cleanups.push(() => openDialog?.remove());
  const links = Array.from(element.querySelectorAll<HTMLAnchorElement>('[data-lpb-lightbox]'));
  links.forEach((link, index) => on(link, 'click', (event: MouseEvent) => {
    event.preventDefault();
    open(index);
  }, cleanups));

  function open(start: number) {
    let index = start;
    const dialog = document.createElement('dialog');
    dialog.className = 'lpb-lightbox';
    dialog.innerHTML = '<button type="button" class="lpb-lightbox__close" aria-label="Close">×</button><button type="button" class="lpb-lightbox__prev" aria-label="Previous">‹</button><img class="lpb-lightbox__image" alt=""><button type="button" class="lpb-lightbox__next" aria-label="Next">›</button>';
    const img = dialog.querySelector('img')!;
    const show = () => { img.src = links[index].href; img.alt = links[index].querySelector('img')?.alt ?? ''; };
    dialog.querySelector('.lpb-lightbox__close')!.addEventListener('click', () => dialog.close());
    dialog.querySelector('.lpb-lightbox__prev')!.addEventListener('click', () => { index = (index - 1 + links.length) % links.length; show(); });
    dialog.querySelector('.lpb-lightbox__next')!.addEventListener('click', () => { index = (index + 1) % links.length; show(); });
    dialog.addEventListener('close', () => { dialog.remove(); openDialog = null; });
    openDialog = dialog;
    show();
    document.body.appendChild(dialog);
    dialog.showModal?.();
  }
  return () => cleanups.forEach((c) => c());
}

function formBehavior(element: HTMLElement): Cleanup {
  const form = element as HTMLFormElement;
  const message = form.querySelector<HTMLElement>('.lpb-form__message');
  const cleanups: Cleanup[] = [];
  if (form.method.toLowerCase() !== 'post' || typeof fetch === 'undefined') return () => {};
  on(form, 'submit', async (event: SubmitEvent) => {
    event.preventDefault();
    const data: Record<string, unknown> = {};
    new FormData(form).forEach((value, key) => {
      const name = key.endsWith('[]') ? key.slice(0, -2) : key;
      data[name] = key.endsWith('[]') ? [...((data[name] as unknown[]) ?? []), value] : value;
    });
    const button = form.querySelector<HTMLButtonElement>('[type="submit"]');
    if (button) button.disabled = true;
    try {
      // CSRF tokens only ever go to this site, never to a third-party action
      const sameOrigin = new URL(form.action, window.location.href).origin === window.location.origin;
      const csrf = sameOrigin ? document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content : undefined;
      const xsrf = sameOrigin && !csrf ? decodeURIComponent(document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)?.[1] ?? '') : '';
      const response = await fetch(form.action, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(csrf ? { 'X-CSRF-TOKEN': csrf } : {}), ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}) },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error(String(response.status));
      form.reset();
      show(form.dataset.success || 'Sent.', false);
    } catch {
      show('Something went wrong. Please try again.', true);
    } finally {
      if (button) button.disabled = false;
    }
  }, cleanups);
  function show(text: string, error: boolean) {
    if (!message) return;
    message.textContent = text;
    message.hidden = false;
    message.classList.toggle('is-error', error);
  }
  return () => cleanups.forEach((c) => c());
}

interface MenuItem { label: string; url: string; target?: string; children?: MenuItem[] }

function navMenuBehavior(element: HTMLElement): Cleanup {
  const list = element.querySelector<HTMLElement>('[data-lpb-menu]');
  const toggle = element.querySelector<HTMLButtonElement>('[data-lpb-toggle]');
  const cleanups: Cleanup[] = [];
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  if (toggle) on(toggle, 'click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    element.classList.toggle('is-open', open);
  }, cleanups);

  const render = (items: MenuItem[]): string => items.map((item) => {
    const href = safeUrl(item.url) ?? '#';
    const current = typeof window !== 'undefined' && href === window.location.pathname ? ' aria-current="page"' : '';
    const target = item.target === '_blank' ? ' target="_blank" rel="noopener noreferrer"' : '';
    const children = item.children?.length ? `<ul class="lpb-nav__submenu">${render(item.children)}</ul>` : '';
    return `<li class="lpb-nav__item${children ? ' has-children' : ''}"><a href="${escapeHtml(href)}"${target}${current}>${escapeHtml(item.label)}</a>${children}</li>`;
  }).join('');

  if (list && element.dataset.location && typeof fetch !== 'undefined') {
    fetch(`${(element.dataset.api ?? '/lpb/api').replace(/\/$/, '')}/menus/${encodeURIComponent(element.dataset.location)}`, { headers: { Accept: 'application/json' }, signal: controller?.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((menu) => { if (menu?.items) list.innerHTML = render(menu.items); })
      .catch(() => {});
  }
  return () => { controller?.abort(); cleanups.forEach((c) => c()); };
}

function playlistBehavior(element: HTMLElement): Cleanup {
  const stage = element.querySelector<HTMLElement>('.lpb-playlist__stage');
  const items = Array.from(element.querySelectorAll<HTMLButtonElement>('.lpb-playlist__item'));
  const cleanups: Cleanup[] = [];
  items.forEach((item) => on(item, 'click', () => {
    const src = item.dataset.src;
    if (!stage || !src) return;
    const player = document.createElement(item.dataset.kind === 'file' ? 'video' : 'iframe');
    player.setAttribute('src', src);
    if (player instanceof HTMLVideoElement) { player.controls = true; player.autoplay = true; player.playsInline = true; }
    else { player.setAttribute('title', item.dataset.title ?? 'Video'); player.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen'); player.setAttribute('allowfullscreen', ''); player.setAttribute('frameborder', '0'); }
    stage.replaceChildren(player);
    items.forEach((other) => (other === item ? other.setAttribute('aria-current', 'true') : other.removeAttribute('aria-current')));
  }, cleanups));
  return () => cleanups.forEach((c) => c());
}

function readingBehavior(element: HTMLElement): Cleanup {
  const bar = element.querySelector<SVGElement | HTMLElement>('.lpb-progress-tracker__bar');
  const percent = element.querySelector<HTMLElement>('.lpb-progress-tracker__percent');
  let frame = 0;
  const update = () => {
    frame = 0;
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const value = scrollable > 0 ? Math.round(Math.min(1, Math.max(0, window.scrollY / scrollable)) * 100) : 100;
    element.setAttribute('aria-valuenow', String(value));
    if (bar instanceof SVGElement) bar.setAttribute('stroke-dashoffset', String(100 - value));
    else if (bar) bar.style.width = `${value}%`;
    if (percent) percent.textContent = `${value}%`;
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
  return () => { window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); cancelAnimationFrame(frame); };
}

function offCanvasBehavior(element: HTMLElement): Cleanup {
  const dialog = element.querySelector<HTMLDialogElement>('dialog');
  const cleanups: Cleanup[] = [];
  if (!dialog) return () => {};
  const open = element.querySelector('[data-lpb-open]');
  const close = element.querySelector('[data-lpb-close]');
  if (open) on(open, 'click', () => (dialog.showModal ? dialog.showModal() : dialog.setAttribute('open', '')), cleanups);
  if (close) on(close, 'click', () => (dialog.close ? dialog.close() : dialog.removeAttribute('open')), cleanups);
  // Only a pointer click on the backdrop closes it (keyboard clicks have no coordinates)
  on(dialog, 'click', (event: MouseEvent) => {
    if (event.target !== dialog || event.detail === 0) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close?.();
  }, cleanups);
  return () => cleanups.forEach((c) => c());
}
