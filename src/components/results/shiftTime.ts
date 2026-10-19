/**
 * Verschiebt eine Uhrzeit um Minuten und meldet, ob dabei der Tag wechselt.
 * Wird für „Früher/Später" ohne EFA-Session benutzt: jede Seite ist eine
 * eigene Suche mit verschobener Abfahrtszeit.
 */
export function shiftTime(time: string, minutes: number): { time: string; days: number } {
  const [hh, mm] = time.split(":").map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return { time, days: 0 };

  const total = hh * 60 + mm + minutes;
  const days = Math.floor(total / 1440);
  const rest = ((total % 1440) + 1440) % 1440;
  const outH = String(Math.floor(rest / 60)).padStart(2, "0");
  const outM = String(rest % 60).padStart(2, "0");
  return { time: `${outH}:${outM}`, days };
}
