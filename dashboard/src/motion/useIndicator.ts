import { useLayoutEffect, useRef, type RefObject } from "react";

/** A pill or underline that slides to the chosen item of a row, as the
 * transitions.dev "tabs sliding" pattern does. It sets --x, --y, --w and --h on
 * the row; CSS draws and moves the indicator, and only after the first place is
 * set, so a page load never animates. `chosen` is a selector inside the row. */
export function useIndicator<T extends HTMLElement>(
  chosen: string,
  key: unknown,
): RefObject<T | null> {
  const row = useRef<T>(null);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const place = () => {
      const item = el.querySelector<HTMLElement>(chosen);
      if (!item) {
        el.style.removeProperty("--w");
        return;
      }
      el.style.setProperty("--x", `${item.offsetLeft.toString()}px`);
      el.style.setProperty("--y", `${item.offsetTop.toString()}px`);
      el.style.setProperty("--w", `${item.offsetWidth.toString()}px`);
      el.style.setProperty("--h", `${item.offsetHeight.toString()}px`);
    };
    place();
    // Let the first place settle before the indicator may move.
    const ready = requestAnimationFrame(() => {
      el.dataset.indicator = "ready";
    });
    // Wrapping rows move their items when the width changes.
    const watch =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    watch?.observe(el);
    return () => {
      cancelAnimationFrame(ready);
      watch?.disconnect();
    };
  }, [chosen, key]);
  return row;
}
