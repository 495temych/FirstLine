import { useState } from "react";

export type Theme = "light" | "dark";

const KEY = "firstline-theme";

/** The mode a visitor chose, or else their system's. */
export function initialTheme(): Theme {
  const saved = window.localStorage.getItem(KEY);
  if (saved === "light" || saved === "dark") return saved;
  // jsdom, which the tests run in, may have no working matchMedia.
  const host = window as Partial<Pick<Window, "matchMedia">>;
  const dark =
    typeof host.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  return dark ? "dark" : "light";
}

/** Light or dark, as Foundry offers: the `dark` class on <html> switches every
 * token in foundry.css, and BoardUI's with them. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    const first = initialTheme();
    document.documentElement.classList.toggle("dark", first === "dark");
    return first;
  });
  const choose = (next: Theme) => {
    window.localStorage.setItem(KEY, next);
    document.documentElement.classList.toggle("dark", next === "dark");
    setTheme(next);
  };
  return [theme, choose];
}
