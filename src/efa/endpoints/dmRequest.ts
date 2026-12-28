import { efaDate, efaTime } from "@/lib/zone";
import { distanceMeters } from "@/lib/geo";
import type { TransportMode } from "@/domain/transportModes";
import { MODE_PARAMS } from "@/domain/transportModes";
import { efaGet } from "../client";
import { mapDepartures } from "../mappers/dm";
import type { Wire } from "../wire";
import type { Departure } from "@/domain/departure";
import type { EfaLanguage } from "@/i18n/config";

/*
  Wie viele Zeilen EFA fuer eine Koordinate liefern darf.

  EFA verteilt `limit` ueber die Halte und laesst einen Halt weg, wenn sein
  Block nicht mehr hineinpasst. Bei `limit=60` lieferte die Position
  "11.2817104,46.316671" (Vill) nur "Vill, Obervill" (42 Zeilen, davon 3 am
  selben Tag); erst ab 84 kamen "Vill, Cavalesestrasse" (28) und
  "Neumarkt, Altersheim" (14) mit. Deshalb fuer Koordinaten immer 200
  anfragen und erst nach dem Tagesfilter auf den Wunschwert kuerzen. EFA
  deckelt die Antwort selbst bei rund 120 Zeilen.
*/
export const COORD_UPSTREAM_LIMIT = 200;

export async function fetchDepartures(
  stop: string,
  limit = 25,
  options: {
    coord?: string;
    arrivals?: boolean;
    /** Verkehrsmittel-Filter wie in der Suchmaske; leer = alle. */
    modes?: TransportMode[];
    /** Fahrplanzeit "YYYYMMDD" / "HHMM"; ohne Angabe: jetzt (Europe/Rome). */
    date?: string;
    time?: string;
    /** Sprache fuer EFA (`de`/`it`) — bestimmt die Haltestellennamen. */
    language?: EfaLanguage;
  } = {},
): Promise<{ stop: string | null; departures: Departure[] }> {
  const now = new Date();
  // Mit Koordinate: Abfahrten aller Haltestellen im Umkreis (type_dm=coord).
  const byCoord = Boolean(options.coord);
  const coordParam = options.coord ?? "";
  const requested = Math.max(1, Math.trunc(limit));
  /*
    EFA liefert bei `limit=1` eine LEERE Liste (gemessen 25.12. an vier
    Haltestellen: mit 2 kamen zwei Zeilen, mit 1 keine). Der Landing-Ring
    fragt mit 1 nur nach dem Haltestellennamen und bekam deshalb nie einen.
    Also immer mindestens zwei anfragen und danach auf den Wunschwert kürzen.
    Für Koordinaten gilt die hohe Grenze aus `COORD_UPSTREAM_LIMIT`.
  */
  const upstreamLimit = byCoord ? COORD_UPSTREAM_LIMIT : Math.max(2, requested);
  const result = await efaGet<unknown>("XML_DM_REQUEST", {
    language: options.language ?? "de",
    type_dm: byCoord ? "coord" : "stop",
    // Prototyp-Format: "lon:lat:WGS84". Der Doppelpunkt zwischen den Zahlen ist
    // wichtig — URLSearchParams kodiert ein Komma zu %2C, damit liefert EFA
    // eine leere Liste ohne Fehlermeldung.
    name_dm: byCoord ? `${coordParam.replace(",", ":")}:WGS84` : stop,
    mode: "direct",
    useAllStops: 1,
    /*
      KEIN `depType=STOPEVENTS`.

      Mit diesem Parameter liefert EFA bei der Umkreissuche im JSON-Format nur
      noch die Haltefolge EINER Fahrt. Ohne den Parameter ist die Antwort vollstaendig, bei
      Haltestellen-Abfragen und Ankuenften gleich, und der Fahrzeugverlauf
      kommt weiterhin mit (`includeCompleteStopSeq`).
    */
    includeCompleteStopSeq: 1,
    calcOneDirection: 1,
    dmLineSelectionAll: 1,
    // Wie im Prototyp: Verkehrsmittel explizit erlauben.
    /*
      Verkehrsmittel-Filter wie bei den Verbindungen: nur die gewählten
      Parameter senden. Alle drei => kein Filter, EFA zeigt alles.
      Vorher waren Bus/Zug/Seilbahn hier fest eingeschaltet, der Filter der
      Suchmaske wirkte deshalb nur auf Verbindungen.
    */
    includedMeans: "checkbox",
    ...(options.modes && options.modes.length > 0 && options.modes.length < 3
      ? Object.fromEntries(options.modes.flatMap((mode) => MODE_PARAMS[mode].map((key) => [key, true])))
      : { inclMOT_BUS: "true", inclMOT_ZUG: "true", inclMOT_8: "true" }),
    limit: upstreamLimit,
    /*
      Zeitzone des Fahrplans, nicht die des Containers (der läuft in UTC).
      Wählt man in der Maske eine Zeit, gilt die — sonst „jetzt“.
    */
    itdDate: options.date ?? efaDate(now),
    itdTime: options.time ?? efaTime(now),
    // "arr": Ankünfte statt Abfahrten (nur Start gewählt, Ankunft aktiv).
    itdDateTimeDepArr: options.arrivals ? "arr" : "dep",
  });
  if (!result.ok) throw result.error;
  const body = result.data as Wire;
  // Ankünfte stehen in `arrivalList` — für den Haltestellennamen beide lesen.
  const rawList = body?.departureList ?? body?.arrivalList;
  const events = Array.isArray(rawList) ? rawList : [];
  // Nur der angefragte Tag: EFA hängt sonst den Folgetag an.
  const departures = mapDepartures(result.data, options.date ?? efaDate(now));

  /*
    Rückfall für die Entfernung: EFA nennt sie nur für die nächsten zehn
    Haltestellen. Für alle anderen aus den mitgelieferten Koordinaten rechnen —
    sonst fehlt die Angabe ausgerechnet bei einigen Gruppen.
  */
  if (byCoord) {
    const mitte = coordParam.split(",");
    const lon = Number(mitte[0]);
    const lat = Number(mitte[1]);
    if (Number.isFinite(lon) && Number.isFinite(lat)) {
      for (const departure of departures) {
        if (departure.distanceMeters != null || !departure.stopCoords) continue;
        const teile = departure.stopCoords.split(",");
        const stopLon = Number(teile[0]);
        const stopLat = Number(teile[1]);
        if (!Number.isFinite(stopLon) || !Number.isFinite(stopLat)) continue;
        const meters = distanceMeters({ lat, lon }, { lat: stopLat, lon: stopLon });
        departure.distanceMeters = meters;
        /*
          Gehzeit dazu, wenn EFA keine nennt. EFAs eigene Werte liegen bei rund
          80 m/min (88 m → 1, 249 m → 3, 447 m → 6) — dieselbe Größe.
        */
        departure.walkMinutes = Math.max(1, Math.round(meters / 80));
      }
    }
  }

  /*
    Koordinaten bleiben vollständig: EFA liefert alle Halte im Umkreis, und
    der Use-Case kürzt nach dem Cache auf den Wunschwert — so teilen sich
    alle Aufrufer an derselben Koordinate einen Eintrag (siehe
    `COORD_UPSTREAM_LIMIT`). Bei einer Haltestelle nur den Sonderfall
    `limit=1` kürzen; sonst liefert EFA höchstens so viele Zeilen wie
    angefragt, die Vertrags-Fixture hält das fest.
  */
  return {
    stop: events[0]?.stopName ?? null,
    departures: byCoord || requested !== 1 ? departures : departures.slice(0, 1),
  };
}
