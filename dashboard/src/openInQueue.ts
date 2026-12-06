import { createContext, useContext } from "react";

/** Opens a ticket on the Queue's board from anywhere in the app: the Assistant
 * uses it to show where a ticket it couldn't close went. Null outside the app. */
export const OpenInQueue = createContext<((ticketId: string) => void) | null>(
  null,
);

export const useOpenInQueue = () => useContext(OpenInQueue);
