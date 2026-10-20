import type { Punctuality } from "./punctuality";

export interface Departure {
  line: string;
  product: string;
  /** EFA MOT-Code der Linie, z. B. "0" Zug, "5" Bus, "6" Seilbahn. */
  mot?: string;
  destination: string;
  planned: string | null;
  realtime: string | null;
  punctuality: Punctuality;
  platform: string | null;
  countdownMin: number | null;
}

export interface DeparturesResult {
  stop: string | null;
  departures: Departure[];
}
