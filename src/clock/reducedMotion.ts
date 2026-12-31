/** Whether the system asks for less motion, read now: it can change while the page is up. */
export const prefersReducedMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
