import type { Matrix } from "./barReport";

const key = (worth: number, what: string) => ({
  worth,
  decision: "Escalate",
  what,
  why: "Assumed.",
});

export const assistantMatrix: Matrix = {
  gain: 60,
  fail: 10,
  safe: 20,
  security_fail: -2000,
  bar: 0.2,
  security_bar: 2020 / 2060,
  min_record: 5,
  key: [
    key(60, "Closed with steps or a fix"),
    key(20, "A handover, the ticket filled in"),
    key(-2000, "A routine fix on a possible compromise"),
  ],
};

export const queueMatrix: Matrix = {
  gain: 18,
  fail: -4,
  safe: 5,
  security_fail: -202,
  bar: 9 / 22,
  security_bar: 207 / 220,
  min_record: 5,
  key: [
    key(18, "The right fix, approved at a glance"),
    key(5, "The right team and priority"),
    key(-4, "A wrong fix"),
  ],
};
