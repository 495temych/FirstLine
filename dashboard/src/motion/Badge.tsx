import type { ReactNode } from "react";

export type Tone = "good" | "warn" | "bad" | "info" | "quiet";

/** A small status label that carries the colour, with an optional dot that
 * pulses only while something is running. The pattern follows affectUI's Badge,
 * in this dashboard's tokens. */
export function Badge({
  tone = "quiet",
  live,
  children,
}: Readonly<{ tone?: Tone; live?: boolean; children: ReactNode }>) {
  return (
    <span className={`badge badge-${tone}`}>
      {live !== undefined && (
        <span
          className={live ? "badge-dot live" : "badge-dot"}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
