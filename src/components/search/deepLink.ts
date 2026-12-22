import type { Stop } from "@/domain/stop";
import type { SearchOptions } from "@/domain/searchOptions";
import { parseModes } from "@/domain/transportModes";
import { parseCoords } from "@/lib/coords";
import { localNow } from "@/lib/zone";
import type { SearchFormValue } from "./SearchSheet";

/**
 * Die Gegenrichtung zu `shareUrl`: einen geteilten Link wieder zu einer Suche
 * machen.
 *
 * Vorher stand das als 50-zeiliger Effekt in `TimetableApp` und las nur einen
 * Teil dessen, was `shareUrl` schreibt: `routeType`, `maxChanges`,
 * `walkingSpeed` und die Barrierefreiheits-Schalter kamen im Link an und
 * wurden nie gelesen — wer eine Suche mit „keine Treppen" teilte, oeffnete
 * beim Empfaenger eine Suche ohne den Filter. Der Test daneben baut den Link
 * mit `shareUrl` und liest ihn hier wieder ein, damit die beiden Seiten nicht
 * mehr auseinanderlaufen koennen.
 *
 * Zwei Formen, wie im Link: eine Verbindung (`from` + `to`) oder eine
 * Haltestelle fuer die Abfahrten (`stop`). Alles andere ergibt `null` — dann
 * oeffnet der Link nur die App, wie bisher.
 */

/** Fertiger Suchwert aus einem Link; Datum/Zeit sind immer gesetzt. */
export type DeepLink =
  | { kind: "connection"; value: SearchFormValue }
  | { kind: "stop"; stop: Stop };

const ROUTE_TYPES = ["leasttime", "leastinterchange", "leastwalking", "direct"] as const;
const WALKING_SPEEDS = ["normal", "slow", "fast"] as const;
const FLAGS = [
  "noStairs",
  "noEscalators",
  "noElevators",
  "lowPlatformOnly",
  "wheelchair",
  "bikeTakeAlong",
  "longDistance",
] as const;

function oneOf<T extends string>(wert: string | null, erlaubt: readonly T[]): T | undefined {
  return erlaubt.find((eintrag) => eintrag === wert);
}

/** Optionen aus dem Link — dieselben Schluessel, die `shareUrl` schreibt. */
function optionsFrom(params: URLSearchParams): SearchOptions {
  const options: SearchOptions = { modes: parseModes(params.get("modes")) };
  const routeType = oneOf(params.get("routeType"), ROUTE_TYPES);
  if (routeType) options.routeType = routeType;
  const maxChanges = params.get("maxChanges");
  if (maxChanges != null && maxChanges !== "") {
    const zahl = Number(maxChanges);
    if (Number.isFinite(zahl)) options.maxChanges = zahl;
  }
  const walkingSpeed = oneOf(params.get("walkingSpeed"), WALKING_SPEEDS);
  if (walkingSpeed) options.walkingSpeed = walkingSpeed;
  for (const flag of FLAGS) {
    if (params.get(flag) === "1") options[flag] = true;
  }
  return options;
}

/** Halt aus seinen Teilen im Link — ohne Koordinate gibt es keinen Punkt auf der Karte. */
function stopFrom(
  id: string,
  name: string,
  place: string | null,
  coord: string | null,
): Stop | null {
  const point = parseCoords(coord);
  if (!id || !name || !point) return null;
  return { id, name, place: place ?? undefined, coords: `${point.lon},${point.lat}` };
}

export function parseDeepLink(search: string): DeepLink | null {
  const params = new URLSearchParams(search);

  const from = params.get("from");
  const to = params.get("to");
  if (from && to) {
    /*
      Geteilte Verbindung: Name und Koordinate gehoeren dazu, die ID allein
      reicht nicht — es gibt keinen Endpunkt, der eine Haltestelle ueber ihre
      ID aufloest. Aeltere Links ohne Namen oeffnen wie bisher nur die App.
    */
    const fromStop = stopFrom(from, params.get("fromName") ?? "", params.get("fromPlace"), params.get("fromCoord"));
    const toStop = stopFrom(to, params.get("toName") ?? "", params.get("toPlace"), params.get("toCoord"));
    if (!fromStop || !toStop) return null;
    const now = localNow();
    return {
      kind: "connection",
      value: {
        from: fromStop,
        to: toStop,
        via: null,
        date: params.get("date") ?? now.date,
        time: params.get("time") ?? now.time,
        arrival: params.get("arr") === "1",
        options: optionsFrom(params),
      },
    };
  }

  /*
    Abfahrts-Link: genau eine Haltestelle, vollstaendig im Link (siehe oben).
  */
  const stop = stopFrom(
    params.get("stop") ?? "",
    params.get("name") ?? "",
    params.get("place"),
    params.get("coord"),
  );
  return stop ? { kind: "stop", stop } : null;
}
