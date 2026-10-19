export type Priority = "veryLow" | "low" | "normal" | "high" | "veryHigh";

export interface TrafficMessage {
  id: string;
  subject: string;
  title: string;
  html: string;
  priority: Priority;
  provider: string;
  lines: string[];
}

/** The web app shows only these priorities; `low` entries are hidden. */
export const VISIBLE_PRIORITIES: Priority[] = ["normal", "high", "veryHigh"];
