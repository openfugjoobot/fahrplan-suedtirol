/**
 * Zeitangaben für EFA in der Zeitzone des Fahrplans.
 *
 * Der Server läuft im Container in UTC (`/etc/localtime` → Etc/UTC). Mit
 * `getHours()` wäre die Abfrage zwei Stunden daneben: EFA bekäme eine Uhrzeit
 * aus der Vergangenheit und lieferte Einträge ohne Echtzeit.
 *
 * Deshalb wird hier explizit in Europe/Rome gerechnet — unabhängig davon, wie
 * der Host oder der Container konfiguriert ist.
 */
const ZONE = "Europe/Rome";

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "YYYYMMDD" in der Fahrplan-Zeitzone. */
export function efaDate(now: Date = new Date()): string {
  const p = Object.fromEntries(parts.formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}${p.month}${p.day}`;
}

/** "HHMM" in der Fahrplan-Zeitzone. */
export function efaTime(now: Date = new Date()): string {
  const p = Object.fromEntries(parts.formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.hour}${p.minute}`;
}

/** "YYYY-MM-DD" und "HH:MM" — das Format der Suchmaske. */
export function localNow(now: Date = new Date()): { date: string; time: string } {
  const p = Object.fromEntries(parts.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
