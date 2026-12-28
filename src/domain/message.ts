import type { SanitizedHtml } from "./sanitizedHtml";

export type Priority = "veryLow" | "low" | "normal" | "high" | "veryHigh";

export interface TrafficMessage {
  id: string;
  /** EFA-Typ: stopInfo | stopBlocking | lineInfo | lineBlocking. */
  type: string;
  subject: string;
  title: string;
  /** Fremdinhalt (EFA), bereinigt — siehe `SanitizedHtml`. */
  html: SanitizedHtml;
  priority: Priority;
  provider: string;
  lines: string[];
  /** Gueltigkeitsbeginn/-ende (ISO-Datumsteile, z. B. "2026-08-29"). */
  validFrom?: string;
  validTo?: string;
}

/** The web app shows only these priorities; `low` entries are hidden. */
export const VISIBLE_PRIORITIES: Priority[] = ["normal", "high", "veryHigh"];
