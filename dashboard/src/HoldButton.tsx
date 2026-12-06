/* Press and hold to confirm, after Kokonut UI's "AI Tool Approval" (MIT,
   kokonutui.com). The fill sweeps across while it's held, and letting go early
   cancels. Space and Enter hold it too, so a keyboard can confirm. */
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

export const HOLD_MS = 900;

export function HoldButton(
  props: Readonly<{
    label: string;
    hint: string;
    disabled?: boolean;
    onConfirm: () => void;
  }>,
) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hintId = useId();
  const stop = () => {
    setHolding(false);
    clearTimeout(timer.current);
  };
  const start = () => {
    if (props.disabled) return;
    // A key and a pointer can both start a hold; keep only one timer.
    clearTimeout(timer.current);
    setHolding(true);
    timer.current = setTimeout(() => {
      setHolding(false);
      props.onConfirm();
    }, HOLD_MS);
  };
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  return (
    <span className="hold">
      <button
        type="button"
        className={
          holding ? "primary hold-button holding" : "primary hold-button"
        }
        disabled={props.disabled}
        aria-describedby={hintId}
        style={{ "--hold-ms": `${HOLD_MS.toString()}ms` } as CSSProperties}
        onContextMenu={(event) => {
          event.preventDefault();
        }}
        onPointerDown={(event) => {
          // A right click or a pen's barrel button isn't a hold.
          if (event.button === 0) start();
        }}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onBlur={stop}
        onKeyDown={(event) => {
          if ((event.key === " " || event.key === "Enter") && !event.repeat) {
            event.preventDefault();
            start();
          }
        }}
        onKeyUp={(event) => {
          if (event.key === " " || event.key === "Enter") stop();
        }}
      >
        <span className="hold-fill" aria-hidden="true" />
        <span className="hold-text">{props.label}</span>
      </button>
      <small id={hintId} className="hold-hint">
        {props.hint}
      </small>
    </span>
  );
}
