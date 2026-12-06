/** Which workload Evaluation shows: the Queue's overnight batch or the
 * Assistant's conversation. It lives in the link, so a shared one keeps it. */
export type Workload = "queue" | "assistant";

export const workloads = ["assistant", "queue"] as const;

export const workloadLabels: Record<Workload, string> = {
  queue: "Queue: overnight batch",
  assistant: "Assistant: real time",
};

const PARAM = "workload";

export function workloadFrom(search: string): Workload {
  const named = new URLSearchParams(search).get(PARAM);
  return named === "queue" ? "queue" : "assistant";
}

/** The address with this workload in it, keeping the rest. */
export function withWorkload(search: string, workload: Workload): string {
  const params = new URLSearchParams(search);
  params.set(PARAM, workload);
  return `?${params.toString()}`;
}
