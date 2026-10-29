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
    const l = leg as {
      path?: string;
      mode?: { type?: string; number?: string; code?: string };
      departure?: { name?: string };
      arrival?: { name?: string };
    };

    const coords = parsePathToGeoJson(l.path);
    if (coords.length < 2) continue;

    features.push({
      type: "Feature",
      geometry: { type: "LineString", coordinates: coords },
      properties: {
        kind: motKindForLeg({
          code: l.mode?.code,
          modeType: l.mode?.type,
        }),
        line: String(l.mode?.number ?? ""),
        from: String(l.departure?.name ?? ""),
        to: String(l.arrival?.name ?? ""),
      },
    });
  }
  return features;
}

/** Hex-Farben je Gattung (MapLibre kennt kein `var(--x)`). */
export function legColors(dark: boolean): Record<string, string> {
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
  const first = features[0].geometry.coordinates[0];
  const last = features[features.length - 1].geometry.coordinates;
  const end = last[last.length - 1];
  return [
    { type: "Feature", geometry: { type: "Point", coordinates: first }, properties: { role: "start" } },
    { type: "Feature", geometry: { type: "Point", coordinates: end }, properties: { role: "end" } },
  ];
}
