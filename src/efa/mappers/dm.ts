import type { Departure } from "@/domain/departure";
import type { Notice } from "@/domain/notice";
import { derivePunctuality } from "@/domain/punctuality";
import { arr, asWire, num, str, type Wire } from "../wire";
import { mapNotices } from "./notices";
import { parseSequence } from "./tripStop";

/** Tag eines itdDateTime-Knotens als "YYYYMMDD". */
function dayKey(dt: unknown): string | null {
  const value = asWire(dt);
  const year = num(value.year);
  const month = num(value.month);
  const day = num(value.day);
  if (year == null || month == null || day == null) return null;
  return `${year}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`;
}

/** Tag eines itdDateTime-Knotens als "YYYY-MM-DD". */
function dayIso(dt: unknown): string | null {
  const key = dayKey(dt);
  return key ? `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}` : null;
}

/** DM entries carry {hour, minute} objects, not clock strings. */
function clock(dt: unknown): string | null {
  const value = asWire(dt);
  const time = str(value.time);
  if (/^\d{1,2}:\d{2}$/.test(time)) return time;
  const hour = num(value.hour);
  const minute = num(value.minute);
  if (hour == null || minute == null) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/**
 * Abfahrten tragen drei Zeitknoten:
 * - `itdDateTime`            Abfahrtszeit (bei Prognose die erwartete)
 * - `itdDateTimeBaseTimetable` Planzeit laut Fahrplan
 * - `itdRTDateTime`          tatsächliche Echtzeit-Prognose (nur wenn überwacht)
 *
 * Ob eine Prognose existiert, sagt `realtimeTripStatus="MONITORED"` am
 * `itdDeparture`. Früher wurde hier `monitored` gelesen — dieses Attribut
 * gibt es in der DM-Antwort nicht, deshalb galt alles als „keine Echtzeit"
 * und weder Countdown noch „pünktlich" erschienen.
 */
/** `realtimeTripStatus` kann mehrere Werte enthalten ("EXTRA_STOPS|MONITORED"). */
export function isMonitoredStatus(raw: unknown): boolean {
  const status = str(raw).trim().toUpperCase();
  return status.includes("MONITORED") && !status.includes("NOTMONITORED");
}

/**
 * EFA kennzeichnet einen Ausfall je nach Liste unterschiedlich:
 * `DEPARTURE_CANCELLED` (Abfahrten), `ARRIVAL_CANCELLED` (Ankuenfte) und
 * `TRIP_CANCELLED` (ganze Fahrt). In `realtimeTripStatus` steht er auch
 * zusammengesetzt ("TRIP_CANCELLED|MONITORED"). Nur auf
 * `DEPARTURE_CANCELLED` zu pruefen liess die anderen Faelle als planmaessig
 * und damit als „puenktlich“ erscheinen (gemeldet 4.12., Neumarkt/Bozen).
 */
export function isCancelledStatus(raw: unknown): boolean {
  return str(raw)
    .split("|")
    .map((token) => token.trim().toUpperCase())
    .some((token) => token === "CANCELLED" || (token.endsWith("_CANCELLED") && !token.includes("NOT")));
}

/**
 * Meldungen einer Abfahrt. Sie stehen NICHT unter `infos` (das ist meist null),
 * sondern in eigenen Bloecken: `stopInfos.stopInfo` (Haltestelle wird z. B. nicht
 * bedient), `tripInfos.tripInfo` (die Fahrt) und `lineInfos.lineInfo` (die Linie).
 * Jeder Block kann ein einzelner Eintrag oder eine Liste sein.
 */
function departureNotices(entry: unknown): Notice[] | undefined {
  const eintrag = asWire(entry);
  const gesammelt: unknown[] = [];
  const typen = new Set<string>();
  for (const [block, inner] of [
    ["stopInfos", "stopInfo"],
    ["tripInfos", "tripInfo"],
    ["lineInfos", "lineInfo"],
  ] as const) {
    const inhalt = asWire(eintrag[block])[inner];
    if (inhalt) {
      gesammelt.push(inhalt);
      typen.add(inner);
    }
  }
  if (!gesammelt.length) return undefined;
  // Ein Blockname reicht: er ist EFAs Einordnung (Haltestelle/Linie/Fahrt).
  return mapNotices(gesammelt, [...typen][0]);
}

/**
 * Abfahrten ODER Ankünfte. EFA legt das Ergebnis je nach `itdDateTimeDepArr`
 * in `departureList` (dep) oder **`arrivalList`** (arr) ab — der jeweils
 * andere Schlüssel fehlt ganz. Vorher wurde nur `departureList` gelesen,
 * deshalb blieb die Ankunftsansicht leer (die offizielle Webseite liest
 * ebenfalls `arrivalList`).
 */
/**
 * Entfernungen der Haltestellen zum Suchpunkt. EFA legt sie NICHT an der
 * Abfahrt ab, sondern einmal je Haltestelle unter `dm.itdOdvAssignedStops`
 * (`distance` in Metern, `distanceTime` in Gehminuten).
 */
function stopDistances(body: Wire): Map<string, { meters: number; minutes: number | null }> {
  const out = new Map<string, { meters: number; minutes: number | null }>();
  for (const raw of arr(asWire(asWire(body.dm).itdOdvAssignedStops))) {
    const entry = asWire(raw);
    const id = str(entry.stopID).trim();
    const meters = num(entry.distance);
    if (!id || meters == null) continue;
    out.set(id, { meters, minutes: num(entry.distanceTime) });
  }
  return out;
}

export function mapDepartures(payload: unknown, onlyDay?: string): Departure[] {
  const body = asWire(payload);
  const wanted = onlyDay?.replace(/-/g, "") ?? null;
  const list = body.departureList ?? body.arrivalList;
  const distances = stopDistances(body);
  return arr(list)
    .map(asWire)
    /*
      EFA hängt an dieselbe Antwort den Folgetag an (bei dünnem Fahrplan ab
      den Abendstunden). Ohne Tagesvergleich erscheint „05:35" von morgen wie
      eine Abfahrt in wenigen Minuten. Deshalb nur Einträge des angefragten
      Tages durchreichen.
    */
    .filter((entry) => {
      if (!wanted) return true;
      const key = dayKey(entry.dateTime) ?? dayKey(entry.realDateTime);
      return key == null || key === wanted;
    })
    .map((entry) => {
      /*
        `realtimeTripStatus` kann aus mehreren Werten bestehen
        ("EXTRA_STOPS|MONITORED"), deshalb auf Teiltreffer prüfen statt auf
        Gleichheit. "NOTMONITORED" enthält MONITORED als Teilstring, daher
        erst das Negativ ausschliessen.
      */
      const isMonitored = isMonitoredStatus(entry.realtimeTripStatus);
      const status = str(entry.realtimeTripStatus).trim().toUpperCase();
      // Ausfall steht je nach Liste in `realtimeStatus` UND/ODER `realtimeTripStatus`.
      const cancelled =
        isCancelledStatus(entry.realtimeStatus) || isCancelledStatus(entry.realtimeTripStatus);

      // Planzeit aus der Fahrplanbasis, nicht aus der Anzeigezeit.
      /*
        Plan- und Echtzeit je nach Quelle:
        - echte EFA-XML-Antwort: `itdDateTimeBaseTimetable` + `itdRTDateTime`
        - JSON-Fixtures/ältere Aufrufe: `dateTime` + `realDateTime`
        Beides wird bedient, damit die Tests gegen dieselbe Logik laufen.
      */
      const planned = clock(entry.itdDateTimeBaseTimetable) ?? clock(entry.dateTime);
      const rtNode = clock(entry.itdRTDateTime) ?? clock(entry.realDateTime) ?? clock(entry.dateTime);
      // Ein Ausfall hat keine Prognose: sonst wuerde die Planzeit als
      // Echtzeit gelesen und die Fahrt gaelte als „puenktlich“.
      const realtime = isMonitored && !cancelled ? rtNode : null;
      const monitored = isMonitored && !cancelled ? "1" : status === "NOTMONITORED" ? "0" : null;
      const line = asWire(entry.servingLine);
      /*
        EFA liefert die Zugart getrennt: `trainType` ("AV", "EC", "R") und
        `trainNum` ("8525"). `number` enthaelt alles zusammen samt Markenname
        ("FR AV 8525 Frecciarossa") — deshalb stand im Badge der Markenname.
        Getrennt gesetzt steht dort "AV 8525"; `number` bleibt der Rueckfall,
        falls die Felder einmal fehlen.
      */
      const trainType = str(line.trainType).trim();
      const trainNum = str(line.trainNum).trim();
      const lineLabel = trainType && trainNum ? `${trainType} ${trainNum}` : str(line.number).trim();
      // Umkreissuche liefert x/y (lon/lat) direkt am Eintrag; stopID ist eine ID.
      const x = str(entry.x).trim();
      const y = str(entry.y).trim();
      const stopId = str(entry.stopID).trim();
      const entfernung = distances.get(stopId);
      return {
        stopName: str(entry.stopName).trim() || undefined,
        /*
          Fahrzeugverlauf: die Halte davor und danach (EFA liefert sie nur mit
          `includeCompleteStopSeq=1`, das der Aufruf setzt).
        */
        prevStops: parseSequence(entry.prevStopSeq),
        nextStops: parseSequence(entry.onwardStopSeq),
        distanceMeters: entfernung?.meters ?? null,
        walkMinutes: entfernung?.minutes ?? null,
        // Fuer "Haltestelle als Start uebernehmen": die ID steht im Eintrag.
        stopId: str(entry.stopID).trim() || undefined,
        stopCoords: x && y ? `${x},${y}` : undefined,
        /*
          Kennung der Fahrt: `key` ist in EFAs XML-Antwort schlicht das
          `tripCode`-Attribut. Damit laesst sich der komplette Verlauf
          nachladen (siehe TripRun).
        */
        tripKey: str(line.key).trim() || undefined,
        lineStateless: str(line.stateless).trim() || undefined,
        line: lineLabel,
        // EFA meldet den Ausfall nicht als eigenes Feld, sondern im Status.
        cancelled,
        // Meldungen an genau dieser Fahrt (z. B. "Haltestelle wird nicht bedient").
        notices: departureNotices(entry),
        product: str(line.product).trim(),
        mot: str(line.motType).trim() || undefined,
        destination: str(line.direction || line.destination).trim(),
        planned,
        realtime,
        date: dayIso(entry.itdDateTime) ?? dayIso(entry.dateTime) ?? dayIso(entry.realDateTime),
        punctuality: derivePunctuality(planned, realtime, null, monitored),
        /*
          Nur `platformName` ist der Steig („A", „1A", „2"). `platform` ist
          eine interne Bauwerksnummer („5023") und für Fahrgäste wertlos —
          steht `platformName` leer, gibt es keinen Steig zu zeigen.
        */
        platform: str(entry.platformName).trim() || null,
        countdownMin: num(entry.countdown),
      };
    })
    .filter((departure) => departure.line || departure.destination);
}
