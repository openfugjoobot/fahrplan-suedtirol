export const RANGES = [1, 7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

export const RANGE_LABELS: Record<Range, string> = {
  1: "Heute",
  7: "7 Tage",
  30: "30 Tage",
  90: "90 Tage",
};

export function parseRange(raw: string | undefined): Range {
  const value = Number(raw);
  return (RANGES as readonly number[]).includes(value) ? (value as Range) : 7;
}
