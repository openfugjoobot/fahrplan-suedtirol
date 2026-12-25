import { efaDate, efaTime } from "@/lib/zone";
import { distanceMeters } from "@/lib/geo";
import type { TransportMode } from "@/domain/transportModes";
import { MODE_PARAMS } from "@/domain/transportModes";
import { efaGet } from "../client";
import { mapDepartures } from "../mappers/dm";
import type { Wire } from "../wire";
import type { Departure } from "@/domain/departure";
import type { EfaLanguage } from "@/i18n/config";

export async function fetchDepartures(
  stop: string,
  limit = 25,
  options: {
    coord?: string;
    radius?: number;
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
      noch die Haltefolge EINER Fahrt (gemessen 25.12.: am Bahnhof Bozen kamen
      zwoelf Zeilen der Linie 14 statt des Linienmix' der Nachbarhalte; die
      XML-Antwort auf dieselbe Anfrage war vollstaendig, deshalb fiel es lange
      nicht auf). Ohne den Parameter ist die Antwort vollstaendig, bei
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
    limit,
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

  return {
    stop: events[0]?.stopName ?? null,
    departures,
  };
}
