import { useSyncExternalStore } from "react";

const NARROW = "(max-width: 44rem)";

/** Whether the page is phone-wide, so the route runs down instead of across. */
export function useNarrow(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const host = window as Partial<Pick<Window, "matchMedia">>;
      if (typeof host.matchMedia !== "function") return () => undefined;
      const query = host.matchMedia(NARROW);
      query.addEventListener("change", changed);
      return () => {
        query.removeEventListener("change", changed);
      };
    },
    () => {
      const host = window as Partial<Pick<Window, "matchMedia">>;
      return typeof host.matchMedia === "function"
        ? host.matchMedia(NARROW).matches
        : false;
    },
  );
}
