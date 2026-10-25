import type { TripStop } from "@/domain/connection";
import { asWire, num, str } from "../wire";

/** EFA-Zeitstempel "20261025 14:59" -> "14:59". */
export function clockFromStamp(value: unknown): string | null {
  const match = /^\d{8}\s+(\d{1,2}:\d{2})$/.exec(str(value).trim());
  if (!match) return null;
  return match[1].padStart(5, "0");
}

/**
 * Ein Halt aus einem Verlauf (`stopSeq`, `prevStopSeq`, `onwardStopSeq`).
 *
 * Alle drei Quellen haben denselben Aufbau: `name` + `platformName` oben,
 * die Zeiten und Verspaetungen unter `ref` (`arrDateTime`/`depDateTime`,
 * `arrDelay`/`depDelay`, `arrValid`/`depValid`).
 *
 * `delayMin` ist NUR gesetzt, wenn EFA eine echte Prognose hat (`*Valid === "1"`)
 * — sonst `null` („keine Aussage") statt einer erfundenen 0.
 */
export function parseSequenceStop(raw: unknown): TripStop | null {
  const entry = asWire(raw);
  const name = str(entry.name).trim();
  if (!name) return null;

  const ref = asWire(entry.ref);
  const departure = clockFromStamp(ref.depDateTime);
  const arrival = clockFromStamp(ref.arrDateTime);
  const hasDeparture = departure !== null;
  const valid = str(hasDeparture ? ref.depValid : ref.arrValid).trim() === "1";
  const delay = hasDeparture ? num(ref.depDelay) : num(ref.arrDelay);

  return {
    // Nur der komplette Verlauf (STOPSEQCOORD) und die Abfahrtslisten liefern
    // die ID — damit findet die Ansicht den eigenen Halt wieder.
    id: str(ref.id).trim() || undefined,
    name,
    place: str(entry.place).trim() || undefined,
    time: departure ?? arrival,
    delayMin: valid ? (delay ?? 0) : null,
    platform: str(entry.platformName).trim() || null,
    // Nicht jeder Verlauf liefert Koordinaten (die Abfahrtsliste nicht).
    coords: str(ref.coords).trim() || undefined,
  };
}

/** Eine ganze Verlaufsliste (`prevStopSeq`/`onwardStopSeq`/`stopSeq`). */
export function parseSequence(raw: unknown): TripStop[] {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list
    .map(parseSequenceStop)
    .filter((stop): stop is TripStop => stop !== null);
}
