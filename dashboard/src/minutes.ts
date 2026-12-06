/** The Assistant's minutes saved per outcome, [technician, employee]. */
export type Minutes = Record<
  "closed" | "handover" | "try" | "not_it" | "turned_away",
  [number, number]
>;
