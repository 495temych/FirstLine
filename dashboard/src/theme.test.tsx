import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { useTheme } from "./theme";

function Switch() {
  const [theme, setTheme] = useTheme();
  return (
    <button
      type="button"
      onClick={() => {
        setTheme(theme === "dark" ? "light" : "dark");
      }}
    >
      {theme}
    </button>
  );
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
});

it("switches to dark mode and keeps the choice", () => {
  render(<Switch />);
  const button = screen.getByRole("button");
  expect(button.textContent).toBe("light");
  fireEvent.click(button);
  expect(document.documentElement.classList.contains("dark")).toBe(true);
  expect(window.localStorage.getItem("firstline-theme")).toBe("dark");
  fireEvent.click(button);
  expect(document.documentElement.classList.contains("dark")).toBe(false);
  expect(window.localStorage.getItem("firstline-theme")).toBe("light");
});

it("opens in the mode chosen last time", () => {
  window.localStorage.setItem("firstline-theme", "dark");
  render(<Switch />);
  expect(screen.getByRole("button").textContent).toBe("dark");
  expect(document.documentElement.classList.contains("dark")).toBe(true);
});
