import { useEffect, type RefObject } from "react";

/**
 * Moves focus to the next main action when a step changes, for example from "Show answer" to the
 * rating buttons. The button that was just used is gone by then, and without this the browser
 * drops focus to the top of the page. Focus outside `container` is left alone.
 */
export function useFocusRecovery(
  container: RefObject<HTMLElement | null>,
  target: RefObject<HTMLElement | null>,
  step: string
) {
  useEffect(() => {
    const active = document.activeElement;
    const isLost = !active || active === document.body;
    if (isLost || container.current?.contains(active)) {
      target.current?.focus({ preventScroll: true });
    }
  }, [container, target, step]);
}
