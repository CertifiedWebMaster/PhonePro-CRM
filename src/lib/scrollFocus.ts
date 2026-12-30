/**
 * Smoothly scrolls the viewport (or nearest scroll container) to an updated element
 * and briefly applies an electric-lime highlight ring so the user immediately sees
 * where the update occurred.
 */
export function focusElement(
  target: HTMLElement | string | null | undefined,
  options?: { block?: ScrollLogicalPosition; highlight?: boolean; delayMs?: number }
): void {
  const { block = 'center', highlight = true, delayMs = 60 } = options || {};

  const run = () => {
    const el =
      typeof target === 'string'
        ? document.getElementById(target)
        : target instanceof HTMLElement
        ? target
        : null;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    el.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block,
      inline: 'nearest',
    });

    if (highlight) {
      el.classList.remove('update-focus-flash');
      // Force reflow so rapid consecutive updates re-trigger the animation cleanly
      void el.offsetWidth;
      el.classList.add('update-focus-flash');
      window.setTimeout(() => {
        el.classList.remove('update-focus-flash');
      }, 1500);
    }
  };

  if (delayMs > 0) {
    window.setTimeout(() => {
      window.requestAnimationFrame(run);
    }, delayMs);
  } else {
    window.requestAnimationFrame(run);
  }
}
