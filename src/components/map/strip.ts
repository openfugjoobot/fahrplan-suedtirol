/**
 * Geometrie der Kartenbewegung: wo der sichtbare Streifen liegt und wie die
 * Karte dorthin faehrt.
 *
 * Eigene Datei, weil das nichts mit der Karten-Oberflaeche zu tun hat: reine
 * Rechnung auf Leaflet-Objekten, ohne React und ohne Zustand.
 */
import type { Map as LeafletMap } from "leaflet";
import { clampZoom } from "./mapLayer";

/**
 * Sichtbarer Streifen der Karte: oben unter der Suchmaske, unten ueber dem
 * Sheet. Alles dazwischen ist Karte, alles darueber und darunter verdeckt.
 */
export function visibleStrip(map: LeafletMap): { top: number; bottom: number } {
  const box = map.getContainer().getBoundingClientRect();
  const mask = document.querySelector("form[data-search-form]");
  const maskBottom = mask ? mask.getBoundingClientRect().bottom : box.top;
  const sheet = document.querySelector<HTMLElement>("[data-testid='drag-sheet']");
  const sheetTop = sheet ? sheet.getBoundingClientRect().top : box.bottom;
  const top = Math.max(0, Math.round(maskBottom - box.top) + 12);
  const bottom = Math.max(top + 40, Math.round(Math.min(sheetTop, box.bottom) - box.top));
  return { top, bottom };
}

/** Fahrverhalten automatischer Bewegungen — kurz und leicht einlaufend. */
export const FLY = { duration: 0.75, easeLinearity: 0.2 } as const;

/** Systemeinstellung „Bewegung reduzieren" respektieren. */
export function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Index des Spurpunkts, der einer Koordinate am naechsten liegt. Damit laesst
 * sich die Fahrspur am Standort des Fahrzeugs teilen (gefahren / noch offen) —
 * die Spur selbst kennt keine Haltestellen, nur Punkte.
 */
export function nearestPathIndex(
  points: Array<[number, number]>,
  coords: { lat: number; lon: number },
): number {
  let bester = 0;
  let besterAbstand = Infinity;
  for (let index = 0; index < points.length; index += 1) {
    const dLat = points[index][0] - coords.lat;
    const dLon = points[index][1] - coords.lon;
    const abstand = dLat * dLat + dLon * dLon;
    if (abstand < besterAbstand) {
      besterAbstand = abstand;
      bester = index;
    }
  }
  return bester;
}

/**
 * Faehrt die Karte in EINER Bewegung so, dass `coords` im sichtbaren Streifen
 * landet. Vorher liefen hier `setView` + `panBy` nacheinander (zwei Spruenge)
 * plus ein zweiter Korrekturlauf — das war sichtbar ruckelig.
 *
 * Gerechnet wird vorwaerts: Punkt auf Ziel-Zoom projizieren, um die Verschiebung
 * ins Streifenzentrum korrigieren, wieder auspacken — das ist der Mittelpunkt,
 * auf den die Fahrt zielt.
 */
export function flyToStrip(
  map: LeafletMap,
  coords: { lat: number; lon: number },
  zoom: number,
  strip: { top: number; bottom: number },
  targetX: number,
): void {
  const size = map.getSize();
  const targetZoom = clampZoom(map, zoom);
  const targetY = strip.top + (strip.bottom - strip.top) / 2;
  const projected = map.project([coords.lat, coords.lon], targetZoom);
  const center = map.unproject(
    projected.subtract([targetX - size.x / 2, targetY - size.y / 2]),
    targetZoom,
  );
  map.stop();
  if (reducedMotion()) map.setView(center, targetZoom, { animate: false });
  else map.flyTo(center, targetZoom, FLY);
}

/** Punkt in einer Spanne halten. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}
