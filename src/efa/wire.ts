/**
 * Loose structural types for EFA responses.
 *
 * The wire format is deeply nested and partially undocumented, so mappers read
 * it through these aliases instead of `any`. Every field the app relies on is
 * declared; unknown extras stay accessible via the index signature.
 */
export type Wire = Record<string, unknown>;

export function arr<T>(value: T | T[] | null | undefined): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

export function asWire(value: unknown): Wire {
  return (value ?? {}) as Wire;
}

export function str(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

export function num(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** EFA nests single items and lists interchangeably. */
export function firstWire(value: unknown): Wire | null {
  const list = arr<unknown>(value as unknown[]);
  return list.length > 0 ? asWire(list[0]) : null;
}
