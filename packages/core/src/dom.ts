/** DOM helpers shared by the behaviours. */

export type Cleanup = () => void;

export function on(target: EventTarget, type: string, listener: (event: any) => void, cleanups: Cleanup[]): void {
  target.addEventListener(type, listener);
  cleanups.push(() => target.removeEventListener(type, listener));
}

/**
 * Calls `schedule` on window scroll and resize, and on the scroll of any
 * scrolling element (a framed live player scrolls its own viewport), only
 * while the element is on screen (always, without IntersectionObserver),
 * and once when it starts.
 */
export function onScrollWhileVisible(element: Element, schedule: () => void, cleanups: Cleanup[]): void {
  let listening = false;
  const listen = (enable: boolean) => {
    if (enable === listening) return;
    listening = enable;
    if (enable) {
      window.addEventListener('scroll', schedule, { passive: true });
      // Scroll events of elements do not bubble: catch them on the way down
      document.addEventListener('scroll', schedule, { passive: true, capture: true });
      window.addEventListener('resize', schedule);
      schedule();
    } else {
      window.removeEventListener('scroll', schedule);
      document.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
    }
  };
  cleanups.push(() => listen(false));
  if (typeof IntersectionObserver === 'undefined') {
    listen(true);
    return;
  }
  const visibility = new IntersectionObserver((entries) => listen(entries.some((entry) => entry.isIntersecting)));
  visibility.observe(element);
  cleanups.push(() => visibility.disconnect());
}
