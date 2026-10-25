export type Priority = "veryLow" | "low" | "normal" | "high" | "veryHigh";

export interface TrafficMessage {
  id: string;
  /** EFA-Typ: stopInfo | stopBlocking | lineInfo | lineBlocking. */
  type: string;
  subject: string;
  title: string;
  html: string;
  priority: Priority;
  provider: string;
  lines: string[];
  /** Gueltigkeitsbeginn/-ende (ISO-Datumsteile, z. B. "2026-08-29"). */
  validFrom?: string;
  validTo?: string;
}

/** The web app shows only these priorities; `low` entries are hidden. */
export const VISIBLE_PRIORITIES: Priority[] = ["normal", "high", "veryHigh"];
