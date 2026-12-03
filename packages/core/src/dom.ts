/** DOM helpers shared by the behaviours. */

export type Cleanup = () => void;

export function on(target: EventTarget, type: string, listener: (event: any) => void, cleanups: Cleanup[]): void {
  target.addEventListener(type, listener);
  cleanups.push(() => target.removeEventListener(type, listener));
}

/**
 * Calls `schedule` on window scroll and resize, only while the element is on
 * screen (always, without IntersectionObserver), and once when it starts.
 */
export function onScrollWhileVisible(element: Element, schedule: () => void, cleanups: Cleanup[]): void {
  let listening = false;
  const listen = (enable: boolean) => {
    if (enable === listening) return;
    listening = enable;
    if (enable) {
      window.addEventListener('scroll', schedule, { passive: true });
      window.addEventListener('resize', schedule);
      schedule();
    } else {
      window.removeEventListener('scroll', schedule);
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
