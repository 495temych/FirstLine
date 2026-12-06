import { act, fireEvent } from "@testing-library/react";
import { HOLD_MS } from "./HoldButton";

/** Presses a hold-to-confirm button for as long as it asks. */
export async function hold(button: HTMLElement) {
  fireEvent.pointerDown(button, { button: 0 });
  await act(async () => {
    await new Promise((done) => setTimeout(done, HOLD_MS + 20));
  });
}
