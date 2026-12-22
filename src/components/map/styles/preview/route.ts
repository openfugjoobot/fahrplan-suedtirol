import { LIGHT, DARK } from "../palette.generated";
import { motKindForLeg } from "@/components/ui/mot";

/**
 * Fahrt-Linie: eine EFA-Verbindung als GeoJSON.
 *
 * Der Geometrieweg ist derselbe wie in der App: `leg.path` ist eine
 * Leerzeichen-getrennte Liste ``lon,lat``-Paare (kein GeoJSON, kein encoded
 * polyline). `parsePath` im Hauptprojekt liefert daraus `[lat, lon]`; hier
 * direkt `[lon, lat]`, weil GeoJSON diese Reihenfolge erwartet.
 *
 * Jede Etappe wird ein eigenes Feature mit ihrer Gattung als Eigenschaft —
 * Farbe und Strichmuster setzt der Layer, nicht der Aufrufer.
 */

export interface LegFeature {
  type: "Feature";
  geometry: { type: "LineString"; coordinates: Array<[number, number]> };
  properties: {
    kind: string;
    /** Linienbezeichnung, z.B. "17119" — nur fuer Debug/Label. */
    line: string;
    from: string;
    to: string;
    /**
     * Umstiegs-Fussweg (aus `raw.footpath`). Traegt dieselbe `kind: "walk"`
     * wie eine Fussweg-Etappe, damit Farbe und Strichmuster aus einem Layer
     * kommen — unterschieden wird nur, woher er stammt.
     */
    transfer?: boolean;
  };
}

/** ``"11.35,46.49 11.36,46.50"`` → GeoJSON-Koordinaten ``[lon, lat]``. */
export function parsePathToGeoJson(path?: string | null): Array<[number, number]> {
  if (!path) return [];
  const out: Array<[number, number]> = [];
  for (const pair of path.trim().split(/\s+/)) {
    const [lonRaw, latRaw] = pair.split(",");
    const lon = Number(lonRaw);
    const lat = Number(latRaw);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    if (Math.abs(lon) > 180 || Math.abs(lat) > 90) continue;
    out.push([lon, lat]);
  }
  return out;
}

/**
 * EFA-JSON: ein Wert, ein Objekt mit numerischen Schluesseln oder eine Liste.
 *
 * Gemessen an der echten Antwort (29.10., EFA02): `legs` ist ein OBJEKT
 * `{ "0": {...}, "1": {...}, "2": {...} }` — weder Array noch `{leg:[...]}`.
 * Der frueher hier benutzte `Array.isArray(...) ? ... : []` hat deshalb
 * immer null Etappen geliefert (`routeFeatures: 0`). Alle drei Formen werden
 * jetzt abgefangen, die Objektform ueber `Object.values` in Schluesselreihenfolge.
 */
function legList(value: unknown): unknown[] {
  if (value == null) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "object") {
    const v = value as { leg?: unknown } & Record<string, unknown>;
    const inner = v.leg;
    if (inner != null) return Array.isArray(inner) ? inner : [inner];
    return Object.values(v);
  }
  return [];
}

/**
 * Verbindung → GeoJSON-Features.
 *
 * Die Huellen (`{ leg: {...} }`) und die Objektform oben werden abgefangen,
 * statt sich auf eine Form zu verlassen.
 *
 * Die Gattung kommt aus `motKindForLeg`, also derselben Regel wie Badge und
 * Detailansicht: Ersatzbus-Code 17 vor `mode.type` vor `motType`. Kein
 * zweiter Codesatz hier.
 */
export function legsToFeatures(trip: unknown): LegFeature[] {
  const legs = legList((trip as { legs?: unknown })?.legs);

  const features: LegFeature[] = [];
  for (const wrapper of legs) {
    const leg = (wrapper as { leg?: unknown })?.leg ?? wrapper;
    /*
      Zwei Formen: die ROHE EFA-Etappe traegt `mode: {code, type}` und
      `points`; die App-Connection (`@/domain/connection`) traegt `code`,
      `modeType` und `mot` FLACH — `MapViewLibre` bekommt diese Form.

      Vorher las der Code nur `l.mode?.code`; bei einer App-Connection waren
      alle drei Felder `undefined`, `motKindForLeg` fiel auf `motKind(undefined)`
      und damit auf "bus" zurueck. Ergebnis: jede Linie in Bus-Blau, waehrend
      Leaflet (das `motKindForLeg(leg)` direkt aufruft) die richtige Farbe
      zeichnete. Beide Formen werden jetzt gelesen.
    */
    const l = leg as {
      path?: string;
      mode?: { type?: string; number?: string; code?: string };
      /** App-Form: flach, siehe Leg in @/domain/connection. */
      code?: string;
      modeType?: string;
      mot?: string;
      departure?: { name?: string; coords?: string; ref?: { coords?: string } };
      arrival?: { name?: string; coords?: string; ref?: { coords?: string } };
      /** App-Form: die rohe EFA-Etappe, inkl. `footpath`, siehe domain/connection. */
      raw?: unknown;
    };

    const coords = parsePathToGeoJson(l.path);
    if (coords.length < 2) continue;

    features.push({
      type: "Feature",
      geometry: { type: "LineString", coordinates: coords },
      properties: {
        /*
          `code` gehoert mit: die EFA-Antwort markiert Ersatzbusse ueber
          `mode.code: "17"`, waehrend `mode.type` ein gewoehnlicher Bus (3)
          bleibt. Ohne den Code fiel jeder Ersatzbus auf Bus-Farbe zurueck und
          die Linie sah anders aus als in der Leaflet-Fassung, die
          `motKindForLeg` mit allen drei Feldern aufruft.
        */
        kind: motKindForLeg({
          code: l.code ?? l.mode?.code,
          modeType: l.modeType ?? l.mode?.type,
          mot: l.mot,
        }),
        line: String(l.mode?.number ?? ""),
        from: String(l.departure?.name ?? ""),
        to: String(l.arrival?.name ?? ""),
      },
    });

    /*
      Umstiegs-Fussweg dieser Etappe zeichnen.

      Die EFA-Antwort legt ihn NICHT in `leg.path`, sondern als eigene Liste
      `raw.footpath[].footpathElem[]` mit `orig`/`dest` je Wegstueck. Ohne
      diesen Schritt springt die Linie zwischen zwei Etappen ueber die Luecke:
      am Oberbozen-Bahnhof 55 m, am Bozner Bahnhof 87 m — und im Detail steht
      dort trotzdem ein Fussweg-Schritt.

      Farbe und Strichmuster kommen aus demselben `kind: "walk"` wie eine
      echte Fussweg-Etappe, damit die Karte nicht zwei Grautoene zeigt. Die
      Treppen (`type: STAIRS`) bekommen keine eigene Optik: auf dieser Karte
      ist ein Umstieg zu Fuss ein Umstieg zu Fuss.
    */
    for (const teil of footpathLegs(l.raw)) {
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: teil },
        properties: {
          kind: "walk",
          line: "",
          from: String(l.arrival?.name ?? ""),
          to: "",
          transfer: true,
        },
      });
    }
  }
  return features;
}

/**
 * Umstiegs-Fusswege einer Etappe als Linien.
 *
 * `raw.footpath` ist eine Liste von Bloecken (Vorbereitung/Nachbereitung),
 * jeder Block eine Liste `footpathElem`. Jedes Element laeuft von `orig` nach
 * `dest`, beide mit `x`/`y` als String. Ein Element ohne brauchbare
 * Koordinaten faellt weg — lieber eine Luecke als eine Linie zum Nullpunkt.
 *
 * Die Stuecke werden NICHT zu einer Linie verkettet: sie koennen an einer
 * Treppe die Ebene wechseln, und eine gerade Verbindung zwischen zwei
 * Ebenen waere eine Luege. Jedes Stueck bleibt fuer sich.
 */
function footpathLegs(raw: unknown): Array<Array<[number, number]>> {
  const bloecke = (raw as { footpath?: unknown })?.footpath;
  if (!Array.isArray(bloecke)) return [];

  const punkt = (p?: { x?: string | number; y?: string | number }) => {
    const lon = Number(p?.x);
    const lat = Number(p?.y);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
    if (Math.abs(lon) > 180 || Math.abs(lat) > 90) return null;
    return [lon, lat] as [number, number];
  };

  const out: Array<Array<[number, number]>> = [];
  for (const block of bloecke) {
    const elemente = (block as { footpathElem?: unknown })?.footpathElem;
    if (!Array.isArray(elemente)) continue;
    for (const el of elemente) {
      const e = el as {
        orig?: { x?: string; y?: string };
        dest?: { x?: string; y?: string };
      };
      const a = punkt(e.orig);
      const b = punkt(e.dest);
      if (!a || !b) continue;
      // Ein Stueck ohne Ausdehnung ist kein Weg, sondern ein Datenrest.
      if (a[0] === b[0] && a[1] === b[1]) continue;
      out.push([a, b]);
    }
  }
  return out;
}

/**
 * Halte entlang der Verbindung als Punkte.
 *
 * Quelle sind die bereits gezeichneten Etappen (`departure`/`arrival`) plus
 * die Zwischenhalte, sofern die Quelle sie mit Koordinaten liefert. Bewusst
 * keine zweite Abfrage: die Karte soll ohne Netz genau das zeigen, was in
 * der Detailansicht steht. Doppelte Punkte (gleicher Halt in zwei Etappen,
 * Umstieg) werden ueber die Koordinaten entprellt — sonst liegt am Umstieg
 * ein Punkt exakt auf dem anderen.
 */
export function stopFeaturesOf(connection: unknown): Array<{
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] };
  /*
    `connection: true` trennt die Halte der GEZEIGTEN Verbindung von denen
    einer laufenden Fahrt: beide liegen in derselben Quelle. Die Karte darf
    Start und Ziel der Verbindung nicht zusätzlich als kleine Punkte über die
    großen Endpunkte malen (gemeldet 18.12.: „über der großen weißen Kugel
    eine kleine").
  */
  properties: { name: string; role: "start" | "stop" | "end"; connection: true };
}> {
  const legs = legList((connection as { legs?: unknown })?.legs)
    .map((wrapper) => (wrapper as { leg?: unknown })?.leg ?? wrapper)
    .filter(Boolean) as Array<{
    points?: Array<{ name?: string; usage?: string; ref?: { coords?: string } }>;
    departure?: { name?: string; coords?: string; ref?: { coords?: string } };
    arrival?: { name?: string; coords?: string; ref?: { coords?: string } };
    intermediateStops?: Array<{ name?: string; coords?: string; ref?: { coords?: string } }>;
  }>;
  if (legs.length === 0) return [];

  /*
    Echte EFA-Antwort (gemessen 29.10.): eine Etappe traegt KEINEN
    `departure`/`arrival`, sondern `points` (Abfahrt, Ankunft) und `stopSeq`
    (alle Halte mit `ref.coords`). Der Mapper der App baut daraus
    `departure`/`arrival`; die Vorschau bekommt die Rohantwort. Deshalb beide
    Formen lesen — sonst bleibt die Halte-Ebene leer, obwohl die Linie da ist.
  */
  const coordsOf = (p?: { coords?: string; ref?: { coords?: string } }) =>
    p?.coords ?? p?.ref?.coords;

  const seen = new Set<string>();
  const out: Array<{
    type: "Feature";
    geometry: { type: "Point"; coordinates: [number, number] };
    properties: { name: string; role: "start" | "stop" | "end"; connection: true };
  }> = [];

  const push = (
    name: string | undefined,
    coords: string | undefined,
    role: "start" | "stop" | "end",
  ) => {
    const point = parsePathToGeoJson(coords)[0];
    if (!point || !name) return;
    const key = `${point[0].toFixed(5)},${point[1].toFixed(5)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: point },
      properties: { name, role, connection: true },
    });
  };

  legs.forEach((leg, index) => {
    const isFirst = index === 0;
    const isLast = index === legs.length - 1;

    /*
      Reihenfolge: erst die Zwischenhalte EINER Etappe, dann Abfahrt und
      Ankunft. Vorher kehrte die `points`-Verzweigung frueh zurueck und liess
      `intermediateStops` liegen — deshalb fehlten in der MapLibre-Fassung
      alle Halte zwischen zwei Knoten, obwohl Leaflet sie zeichnet.

      Die Quelle liefert je nach Endpunkt beide Formen: `points`
      (Abfahrt/Ankunft) und `intermediateStops` (die Halte dazwischen).
      Beide werden gelesen, `points` nur fuer die Endpunkte.
    */
    let fromName: string | undefined;
    let fromCoords: string | undefined;
    let toName: string | undefined;
    let toCoords: string | undefined;

    if (leg.points && leg.points.length > 0) {
      const from =
        leg.points.find((p) => p.usage === "departure") ?? leg.points[0];
      const to =
        leg.points.find((p) => p.usage === "arrival") ?? leg.points[1];
      fromName = from?.name;
      fromCoords = coordsOf(from);
      toName = to?.name;
      toCoords = coordsOf(to);
    } else {
      fromName = leg.departure?.name;
      fromCoords = coordsOf(leg.departure);
      toName = leg.arrival?.name;
      toCoords = coordsOf(leg.arrival);
    }

    push(fromName, fromCoords, isFirst ? "start" : "stop");
    for (const stop of leg.intermediateStops ?? []) {
      push(stop.name, coordsOf(stop), "stop");
    }
    push(toName, toCoords, isLast ? "end" : "stop");
  });

  return out;
}

/** Hex-Farben je Gattung (MapLibre kennt kein `var(--x)`). */
/** Wie `pinColors` in `pins.ts`: benannte Felder statt `Record`, damit der Typ die Schluessel kennt. */
export interface LegColors {
  train: string;
  bus: string;
  cableway: string;
  replacement: string;
  walk: string;
}

export function legColors(dark: boolean): LegColors {
  const l = (dark ? DARK : LIGHT).lines;
  return {
    train: l.train,
    bus: l.bus,
    cableway: l.cable,
    replacement: l.replacement,
    walk: l.walk,
  };
}

/**
 * Umrandung unter der Linie. Aus der Palette, nicht als Literal: der Wert
 * steht in tokens.css (`--map-line-outline`) und ist bewusst in beiden Themes
 * hell — sonst verschwindet die Linie auf dunklem Grund.
 */
export const LEG_OUTLINE_COLOR = LIGHT.lineOutline;

/**
 * Start- und Endpunkt einer Etappenkette als eigene Punkte.
 *
 * Die App zeigt Knoten an jeder Etappen-Grenze (Umstieg) — hier reichen Start
 * und Ziel: sie beantworten die Frage "wo faengt es an, wo hoert es auf",
 * ohne die Karte mit Punkten zuzustellen.
 */
export function endpointsOf(features: LegFeature[]): Array<{
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: { role: "start" | "end" };
}> {
  if (features.length === 0) return [];
  const first = features[0]?.geometry.coordinates[0];
  const letzteLinie = features[features.length - 1]?.geometry.coordinates;
  const end = letzteLinie?.[letzteLinie.length - 1];
  // Ohne Anfangs- und Endpunkt gibt es nichts zu zeichnen.
  if (!first || !end) return [];
  return [
    { type: "Feature", geometry: { type: "Point", coordinates: first }, properties: { role: "start" } },
    { type: "Feature", geometry: { type: "Point", coordinates: end }, properties: { role: "end" } },
  ];
}
