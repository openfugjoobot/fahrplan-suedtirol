/*
  Kalender in der Zeitzone des Fahrplans. Ein „Tag“ der Statistik ist der Tag
  in Europe/Rome, nicht in UTC: sonst zählte der letzte Zug nach Mitternacht
  noch zum Vortag, und der Host läuft auf UTC.
*/

const ZONE = "Europe/Rome";
export const WEEKDAY_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"] as const;

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const hourFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONE,
  hour: "2-digit",
  hourCycle: "h23",
});

/** Tag als `YYYY-MM-DD` in Europe/Rome. */
export function dayInRome(now: Date = new Date()): string {
  return dayFormat.format(now);
}

/** Stunde `00`–`23` in Europe/Rome. */
export function hourInRome(now: Date = new Date()): string {
  const part = hourFormat.formatToParts(now).find((entry) => entry.type === "hour");
  const value = part?.value ?? "00";
  // Manche ICU-Versionen liefern „24“ statt „00“ für Mitternacht.
  return value === "24" ? "00" : value.padStart(2, "0");
}

export function parseDay(day: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const [, year, month, dayOfMonth] = match;
  if (!year || !month || !dayOfMonth) return null;
  const y = Number(year);
  const m = Number(month);
  const d = Number(dayOfMonth);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) {
    return null;
  }
  return { year: y, month: m, day: d };
}

function formatDay(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Wochentag, 0 = Montag … 6 = Sonntag. */
export function weekdayIndex(day: string): number {
  const parsed = parseDay(day);
  if (!parsed) return 0;
  const date = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  return (date.getUTCDay() + 6) % 7;
}

export function weekdayShort(day: string): string {
  return WEEKDAY_SHORT[weekdayIndex(day)] ?? "Mo";
}

/** `Mo` → 0 … `So` → 6. */
export function weekdayFromShort(short: string): number {
  const index = WEEKDAY_SHORT.indexOf(short as (typeof WEEKDAY_SHORT)[number]);
  return index >= 0 ? index : 0;
}

/** Stundenschlüssel für das Wochentag×Stunde-Raster, z. B. `Mo-07`. */
export function slotInRome(now: Date = new Date()): string {
  return `${weekdayShort(dayInRome(now))}-${hourInRome(now)}`;
}

/**
 * Die letzten `count` Tage, aufsteigend und inklusive `endDay`.
 * `count` wird auf 1…366 begrenzt — das Dashboard fragt nie mehr an.
 */
export function lastDays(count: number, endDay: string): string[] {
  const parsed = parseDay(endDay);
  if (!parsed) return [];
  const safe = Math.max(1, Math.min(366, Math.trunc(count)));
  const days: string[] = [];
  for (let offset = safe - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day - offset));
    days.push(
      formatDay(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()),
    );
  }
  return days;
}

/** `2026-12-25` → `25.12.` (kurz, für Achsen). */
export function shortDayLabel(day: string): string {
  const parsed = parseDay(day);
  if (!parsed) return day;
  return `${String(parsed.day).padStart(2, "0")}.${String(parsed.month).padStart(2, "0")}.`;
}
