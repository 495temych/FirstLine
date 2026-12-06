import { useState } from "react";

/** A figure whose changed characters cross-fade in place when a person moves a
 * control, so the eye lands on what moved. The first render never animates:
 * motion answers an action, never a page load. The pattern follows
 * transitions.dev's "number subtle change", written for this dashboard. */
export function Num({ value }: Readonly<{ value: string }>) {
  const [shown, setShown] = useState(value);
  const [last, setLast] = useState<string | null>(null);
  if (shown !== value) {
    // A new value: remember the one it replaces, during render, as React advises
    // for state that follows a prop.
    setLast(shown);
    setShown(value);
  }
  if (last === null) return <span className="num">{value}</span>;
  // Only the run of characters between what stayed at the start and what stayed
  // at the end moves: "CHF 9'999" → "CHF 10'000" moves "10'000", and
  // "CHF 10'000" → "CHF 10'001" moves just the "1".
  let start = 0;
  while (start < value.length && value[start] === last[start]) start += 1;
  let end = 0;
  while (
    end < value.length - start &&
    end < last.length - start &&
    value[value.length - 1 - end] === last[last.length - 1 - end]
  ) {
    end += 1;
  }
  const middle = value.slice(start, value.length - end);
  return (
    <span className="num">
      <span className="sr-only">{value}</span>
      <span aria-hidden="true">{value.slice(0, start)}</span>
      {middle && (
        // A fresh key for each value, so the moved run mounts and animates.
        <span key={value} className="num-in" aria-hidden="true">
          {middle}
        </span>
      )}
      <span aria-hidden="true">{value.slice(value.length - end)}</span>
    </span>
  );
}
