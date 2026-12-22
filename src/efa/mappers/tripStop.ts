import type { TripStop } from "@/domain/connection";
import { asWire, num, str } from "../wire";

/** EFA-Zeitstempel "20261025 14:59" -> "14:59". */
export function clockFromStamp(value: unknown): string | null {
  const match = /^\d{8}\s+(\d{1,2}:\d{2})$/.exec(str(value).trim());
  const zeit = match?.[1];
  if (!zeit) return null;
  return zeit.padStart(5, "0");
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
/**
 * EFAs „keine Angabe" bei Verspaetungen: -9999 (in aelteren Daten auch
 * -99999). Nachgemessen am 25.10. an einer Fahrt, bei der einzelne Halte so
 * markiert waren — und zwar mit `*Valid = "1"`, also nicht als „puenktlich"
 * lesbar. Echte Verfruehungen sind kleine negative Zahlen (ein bis fuenf
 * Minuten), deshalb ist alles ab -999 eindeutig eine Kennzahl und keine Zeit.
 */
const DELAY_SENTINEL = -999;

/** Verspaetung nur durchlassen, wenn sie als Zeit plausibel ist. */
function plausibleDelay(value: number | null): number | null {
  if (value == null) return null;
  // Mehr als ein Tag Abweichung kann kein Fahrplanwert sein.
  if (value <= DELAY_SENTINEL || value > 24 * 60) return null;
  return value;
}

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
  /*
    EFA markiert uebersprungene Halte mit `NO_CALL_AT_STOP` (live gesehen
    18.12. an „Auer, Heide": depDelay -9999, realtimeStatus NO_CALL_AT_STOP).
  */
  const status = `${str(entry.realtimeStatus)}|${str(entry.realtimeTripStatus)}`.toUpperCase();
  const skipped = status.includes("NO_CALL_AT_STOP");

  return {
    // Nur der komplette Verlauf (STOPSEQCOORD) und die Abfahrtslisten liefern
    // die ID — damit findet die Ansicht den eigenen Halt wieder.
    id: str(ref.id).trim() || undefined,
    name,
    place: str(entry.place).trim() || undefined,
    time: departure ?? arrival,
    // Kennzahl (-9999) wird zu „keine Prognose" — sonst stand sie als
    // Verspaetung in der Liste.
    delayMin: valid ? plausibleDelay(delay ?? 0) : null,
    skipped: skipped || undefined,
    platform: str(entry.platformName).trim() || null,
    // Nicht jeder Verlauf liefert Koordinaten (die Abfahrtsliste nicht).
    coords: str(ref.coords).trim() || undefined,
    /*
      Tarifzone des Halts. Steht NUR in `stopSeq[].ref.zone` — die Halte in
      `legs[].points` fuehren sie nicht. Ohne sie laesst sich beim
      Ticketing-Dienst kein Preis erfragen.
    */
    tariffZone: str(ref.zone).trim() || undefined,
  };
}

/** Eine ganze Verlaufsliste (`prevStopSeq`/`onwardStopSeq`/`stopSeq`). */
export function parseSequence(raw: unknown): TripStop[] {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list
    .map(parseSequenceStop)
    .filter((stop): stop is TripStop => stop !== null);
}
