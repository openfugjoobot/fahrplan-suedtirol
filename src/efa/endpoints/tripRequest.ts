import { efaGet } from "../client";
import { EfaUnavailable } from "../errors";
import type { EfaLanguage } from "@/i18n/config";
import { mapConnections } from "../mappers/trip";
import { asWire, firstWire, str, type Wire } from "../wire";
import type { ConnectionsResult, Session } from "@/domain/connection";
import type { SearchOptions } from "@/domain/searchOptions";

// Re-Export für bestehende Importe aus dem Endpoint.
export type { SearchOptions } from "@/domain/searchOptions";

export interface SearchInput {
  from: string;
  to: string;
  via?: string | null;
  date: string;
  time: string;
  arrival: boolean;
  options?: SearchOptions;
  /** Sprache fuer EFA (`de`/`it`) — EFA kennt kein Englisch. */
  language?: EfaLanguage;
}

/**
 * Maps UI options to EFA parameters. Names and values are copied from the
 * original client's getMobilitySettings().
 */
export function buildOptions(options: SearchOptions = {}): Record<string, unknown> {
  const params: Record<string, unknown> = {
    /*
      `ptOptionsActive: 1` aktiviert EFAs Optionsblock. Ohne ihn fehlt die
      Umgebungs-Fußsuche: Fällt die Linie an einer Haltestelle aus, findet EFA
      dann KEINE Verbindung mehr und rutscht bis zur nächsten Fahrt am Abend
      durch (Schmieden/Prags, 25.10.: erste Verbindung 19:40 statt 09:32).
      Mit dem Block geht EFA zu Fuß zu einer Nachbarhaltestelle und routet von
      dort weiter — wie die offizielle Seite.
      Nachgemessen: `ptOptionsActive=1` allein genügt; `useProxFootSearch=1`
      ohne diesen Schalter wirkt nicht.
    */
    ptOptionsActive: 1,
    imparedOptionsActive: 0,
    changeSpeed: "normal",
    /*
      Fernverkehr (`longDistance`): EFA steuert das ueber `lineRestriction`.
      401 = ohne Fernverkehr (lokal/regional), 400 = mit — laut Skill-Referenz
      ist 401 der Standard. Vorher stand hier fest 400, deshalb tat der Filter
      nichts und Fernverkehrszuege waren immer dabei.
    */
    lineRestriction: options.longDistance ? 400 : 401,
    maxChanges: 9,
    routeType: "leasttime",
    itOptionsActive: 1,
  };

  if (options.routeType) params.routeType = options.routeType;
  if (options.maxChanges != null) params.maxChanges = options.maxChanges;
  if (options.walkingSpeed) params.changeSpeed = options.walkingSpeed;

  const impaired =
    options.noStairs ||
    options.noEscalators ||
    options.noElevators ||
    options.lowPlatformOnly ||
    options.wheelchair ||
    options.bikeTakeAlong;

  if (impaired) {
    params.imparedOptionsActive = 1;
    params.ptOptionsActive = 1;
    if (options.noStairs) params.noSolidStairs = 1;
    if (options.noEscalators) params.noEscalators = 1;
    if (options.noElevators) params.noElevators = 1;
    if (options.lowPlatformOnly) params.lowPlatformVhcl = 1;
    if (options.wheelchair) params.wheelchair = 1;
    if (options.bikeTakeAlong) params.bikeTakeAlong = 1;
  }

  // Verkehrsmittel-Filter wie im offiziellen sta_mbk-Widget: Zug → inclMOT_ZUG,
  // Bus → inclMOT_BUS (deckt Stadt- und Regionalbusse ab, inclMOT_6 nicht nötig),
  // Seilbahn → inclMOT_8. Bewusst auch bei allen drei Modi gesendet.
  if (options.modes && options.modes.length > 0) {
    params.includedMeans = "checkbox";
    const map: Record<string, string[]> = {
      train: ["inclMOT_ZUG"],
      bus: ["inclMOT_BUS"],
      cable: ["inclMOT_8"],
    };
    for (const mode of options.modes) {
      for (const key of map[mode] ?? []) params[key] = true;
    }
  }

  return params;
}

function readParam(body: unknown, name: string): string | null {
  const list = (body as { parameters?: unknown })?.parameters;
  const entries = Array.isArray(list) ? list : [];
  const hit = entries.find((e) => (e as { name?: string })?.name === name);
  return hit ? String((hit as { value?: unknown }).value ?? "") : null;
}

/**
 * Orte fuer den Trip-Request aufbereiten. Koordinaten ("lon,lat", z. B. der
 * GPS-Standort) brauchen `type=coord` und das volle Kartenformat
 * "lon:lat:WGS84[DD.ddddd]" — mit `any` liefert EFA eine leere Liste.
 */
function place(value: string): { type: "any" | "coord"; name: string } {
  const coord = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(value.trim());
  if (!coord) return { type: "any", name: value };
  return { type: "coord", name: `${coord[1]}:${coord[2]}:WGS84[DD.ddddd]` };
}

export async function fetchConnections(input: SearchInput): Promise<ConnectionsResult> {
  // Sprache des Nutzers: EFA liefert dann italienische Haltestellennamen.
  const language = input.language ?? "de";
  const originPlace = place(input.from);
  const destinationPlace = place(input.to);
  const params: Record<string, unknown> = {
    // "any": Haltestellen, Adressen (stateless-Kennung), Straßen und POIs.
    type_origin: originPlace.type,
    name_origin: originPlace.name,
    type_destination: destinationPlace.type,
    name_destination: destinationPlace.name,
    itdDate: input.date,
    itdTime: input.time,
    itdTripDateTimeDepArr: input.arrival ? "arr" : "dep",
    odvMacro: true,
    useSuburb: 1,
    // Fünf Verbindungen vom Server holen — mehr zeigt die Liste ohnehin nicht.
    calcNumberOfTrips: 5,
    // Sprache des Nutzers: EFA liefert dann italienische Haltestellennamen.
    language,
    ...buildOptions(input.options),
  };
  if (input.via) {
    params.type_via = "any";
    params.name_via = input.via;
  }

  const result = await efaGet<unknown>("XML_TRIP_REQUEST2", params);
  if (!result.ok) throw result.error;

  const body = result.data as Wire;
  const origin = asWire(body.origin);
  const destination = asWire(body.destination);
  const session: Session | null = readParam(result.data, "sessionID")
    ? {
        sessionId: readParam(result.data, "sessionID") as string,
        requestId: readParam(result.data, "requestID") ?? "1",
      }
    : null;

  /*
    „Ankunft bis HH:MM": EFA liefert aufsteigend — die beste Verbindung (späteste
    Ankunft, die noch vor der Zielzeit liegt) steht also ZULETZT. In der Liste
    wäre dann oben die Nachtfahrt von gestern. Für die Anzeige drehen, damit die
    nächstliegende Ankunft oben steht (wie bei Abfahrten die nächste).
  */
  const connections = mapConnections(result.data);
  if (input.arrival) connections.reverse();

  const originName =
    str(firstWire(asWire(origin.points).point)?.name ?? origin.name) || null;
  const destinationName =
    str(firstWire(asWire(destination.points).point)?.name ?? destination.name) || null;

  /*
    EFA antwortet auch dann mit HTTP 200 und leerer Liste, wenn es die Anfrage
    gar nicht verarbeitet hat — die Orte bleiben dann `null`. Ohne diese
    Unterscheidung sah der Nutzer „keine Verbindungen", wo in Wahrheit der
    Server gestolpert war (gemessen 28.12.: dieselbe Suche lieferte einmal
    `origin: null, connections: []` und eine Minute spaeter fuenf Treffer).

    Eine echte „keine Fahrten zu dieser Zeit"-Antwort loest die Orte trotzdem
    auf (gegengeprueft um 03:30: `origin` gesetzt, sechs Nachtfahrten). Deshalb
    ist „kein Ort" ein Fehler und keine leere Liste.
  */
  if (connections.length === 0 && (originName === null || destinationName === null)) {
    throw new EfaUnavailable("EFA hat die Orte nicht aufgeloest");
  }

  return {
    origin: originName,
    destination: destinationName,
    connections,
    warnings: result.warnings.map((w) => w.message),
    session,
  };
}
