import type { Punctuality } from "./punctuality";

export interface Departure {
  line: string;
  product: string;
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
