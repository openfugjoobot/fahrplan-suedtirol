import type { MapPin } from "@/domain/mapPin";
import { toMapStops, type MapStop } from "./toMapStops";
import { STOPS_ZOOM } from "./mapLayer";
import type { Locale } from "@/i18n/config";

export interface Bounds {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
}

const MIN_RADIUS_M = 1500;
const MAX_RADIUS_M = 25_000;
/** Sicherheitszuschlag auf die halbe Diagonale des Ausschnitts. */
const RADIUS_MARGIN = 1.25;

/*
  Ueberblick unterhalb von z12.

  Bei z10–11 ist der Ausschnitt groesser als Suedtirol; ein Ausschnitts-Radius
  waere also immer gedeckelt und beim Verschieben jedes Mal neu zu laden. EFA
  liefert im 120-km-Kreis um Bozen praktisch seinen ganzen Haltestellenbestand
  (gemessen 18.12.: 3.536 Pins, 1,3 s; bei 250 km nur 3.568). Deshalb wird dort
  EIN fester Satz geladen und im Client unter `overview:<sprache>` gehalten —
  Herauszoomen und Verschieben treffen danach denselben Eintrag.
*/
export const STOPS_OVERVIEW_ZOOM = 12;
export const STOPS_OVERVIEW_RADIUS_M = 120_000;
export const STOPS_OVERVIEW_CENTER = { lat: 46.4983, lon: 11.3548 } as const;

/** Eine EFA-Anfrage: Mittelpunkt und Radius in Metern. */
export interface StopsQuery {
  lat: number;
  lon: number;
  radius: number;
}
/** Der Vorlauf lädt 1,5× Bildschirm, damit ein Pan ohne neue Anfrage trifft. */
export const PREFETCH_FACTOR = 1.5;

function metersPerDegreeLat(): number {
  return 111_320;
}

/**
 * EFA kennt nur Mittelpunkt + Radius. Der Radius muss die halbe Diagonale des
 * Ausschnitts abdecken (nicht nur die Höhe), sonst fehlen die Ecken; winzige
 * Ausschnitte bekommen einen Mindestradius, riesige einen Deckel, damit EFA
 * überhaupt antwortet.
 */
export function radiusForBounds(bounds: Bounds): number {
  const latMid = (bounds.minLat + bounds.maxLat) / 2;
  const latM = Math.abs(bounds.maxLat - bounds.minLat) * metersPerDegreeLat();
  const lonM =
    Math.abs(bounds.maxLon - bounds.minLon) *
    metersPerDegreeLat() *
    Math.cos((latMid * Math.PI) / 180);
  const halfDiagonal = Math.hypot(latM, lonM) / 2;
  return Math.round(
    Math.min(MAX_RADIUS_M, Math.max(MIN_RADIUS_M, halfDiagonal * RADIUS_MARGIN)),
  );
}

/** Ausschnitt um den Mittelpunkt vergrößern, begrenzt auf gültige Koordinaten. */
export function padBounds(bounds: Bounds, factor: number): Bounds {
  const latMid = (bounds.minLat + bounds.maxLat) / 2;
  const lonMid = (bounds.minLon + bounds.maxLon) / 2;
  const latHalf = ((bounds.maxLat - bounds.minLat) / 2) * factor;
  const lonHalf = ((bounds.maxLon - bounds.minLon) / 2) * factor;
  return {
    minLat: Math.max(-90, latMid - latHalf),
    maxLat: Math.min(90, latMid + latHalf),
    minLon: Math.max(-180, lonMid - lonHalf),
    maxLon: Math.min(180, lonMid + lonHalf),
  };
}

/**
 * Welche EFA-Anfrage gehoert zu diesem Ausschnitt?
 *
 * - unter z10: keine (`null`) — die Layer sind dort ohnehin unsichtbar.
 * - z10–11: der feste Ueberblick (immer dieselbe Anfrage, siehe oben).
 * - ab z12: der sichtbare Ausschnitt mit 1,5× Vorlauf, damit ein Pan ohne neue
 *   Anfrage trifft.
 */
export function stopsQuery(bounds: Bounds, zoom: number): StopsQuery | null {
  if (zoom < STOPS_ZOOM) return null;
  if (zoom < STOPS_OVERVIEW_ZOOM) {
    return { ...STOPS_OVERVIEW_CENTER, radius: STOPS_OVERVIEW_RADIUS_M };
  }

  const padded = padBounds(bounds, PREFETCH_FACTOR);
  return {
    lat: (padded.minLat + padded.maxLat) / 2,
    lon: (padded.minLon + padded.maxLon) / 2,
    radius: radiusForBounds(padded),
  };
}

/** Haltestellen fuer den Ausschnitt bzw. den Ueberblick laden. */
export async function loadStopsInBounds(
  bounds: Bounds,
  zoom: number,
  locale: Locale = "en",
): Promise<MapStop[]> {
  const query = stopsQuery(bounds, zoom);
  if (!query) return [];

  const params = new URLSearchParams({
    lat: query.lat.toFixed(5),
    lon: query.lon.toFixed(5),
    radius: String(query.radius),
    // Sprache mitgeben: sonst kommen die Haltestellennamen immer deutsch.
    locale,
  });
  const response = await fetch(`/api/map-pins?${params.toString()}`);
  if (!response.ok) throw new Error(`Haltestellen nicht verfügbar (${response.status})`);
  const body = (await response.json()) as { pins: MapPin[] };

  return toMapStops(body.pins);
}
