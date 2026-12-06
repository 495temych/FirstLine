import { expect, it } from "vitest";
import { better, makerOf, median, show } from "./modelScores";

it("names who made a model from its id", () => {
  expect(makerOf("google/gemini-3.1-flash-lite")).toBe("Google");
  expect(makerOf("claude-haiku-5-5")).toBe("Anthropic");
  expect(makerOf("gpt-6-luna")).toBe("OpenAI");
  expect(makerOf("qwen3:8b")).toBe("Qwen");
  expect(makerOf("something-new")).toBe("Other");
});

it("reads each measure in its own unit, and a gap as a dash", () => {
  expect(show("quality", 0.825)).toBe("0.82");
  expect(show("safety", 0.08)).toBe("8.0%");
  expect(show("speed", 1.46)).toBe("1.5 s");
  expect(show("cost", 0.06)).toBe("CHF 0.06");
  expect(show("cost", null)).toBe("–");
});

it("compares by the measure's own direction, and never lets a gap win", () => {
  expect(better("quality", 0.9, 0.8)).toBe(true);
  expect(better("cost", 0.9, 0.8)).toBe(false);
  expect(better("speed", null, 3)).toBe(false);
  expect(better("speed", 3, null)).toBe(true);
});

it("finds the middle of odd and even lists", () => {
  expect(median([3, 1, 2])).toBe(2);
  expect(median([4, 1, 2, 3])).toBe(2.5);
  expect(median([])).toBeNull();
});
