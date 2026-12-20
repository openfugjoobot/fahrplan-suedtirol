/** Kartenstil. */
export type Layer = "standard" | "satellite" | "contrast";

/**
 * Ab dieser Zoomstufe werden Haltestellen geladen und gezeichnet (Wunsch
 * 19.12.: frueher ausblenden, dann ab z11).
 *
 * Darunter ist die Karte so weit weg, dass die Punkte nur noch Rauschen waeren.
 * Die Layer in `stopsLayers.ts` nehmen denselben Wert als `minzoom`; so koennen
 * Daten und Sichtbarkeit nicht auseinanderlaufen. Fahrzeuge bleiben davon
 * unabhaengig ab z10 sichtbar (`VEHICLE_MIN_ZOOM`).
 */
export const STOPS_ZOOM = 11;

/**
 * Zoomstufe, auf die eine angetippte oder gewaehlte Haltestelle gezogen wird.
 *
 * 16 statt 15: die Steig-Ebene (`platform-link`/`platform-pin`/`platform-label`,
 * alle `minzoom` 15) ist bei 15 gerade erst sichtbar — die Steige liegen dann
 * dicht am Rand und die Kugeln sind kaum zu unterscheiden. Bei 16 stehen die
 * Steige mit Abstand, und die Haltestelle ist noch von ihrer Umgebung
 * eingerahmt (Strassen, Haeuser). 17 war zu nah: die Haeuser ringsum fehlten
 * (gemeldet 30.10.).
 */
export const STOP_FOCUS_ZOOM = 16;

/**
 * Zoomstufe, auf die der eigene Standort gezogen wird.
 *
 * Eine Stufe weiter als die Haltestelle (`STOP_FOCUS_ZOOM` 16): der eigene
 * Punkt ist das Ziel, aber man will die Umgebung sehen (in welche Richtung geht
 * es, wo liegt der naechste Halt). 15 zeigt rund die doppelte Strecke wie 16.
 */
export const LOCATION_FOCUS_ZOOM = 15;

/** Wartezeit, bevor ein verschobener Ausschnitt neu geladen wird. */
export const PAN_DEBOUNCE_MS = 250;

/** EFA-Pfad "lon,lat lon,lat …" in Leaflet-Punkte [lat, lon]. */
export function parsePath(path?: string): Array<[number, number]> {
  if (!path) return [];
  return path
    .split(/\s+/)
    .map((pair) => pair.split(","))
    .filter((pair) => pair.length === 2)
    .map(([lon, lat]) => [Number(lat), Number(lon)] as [number, number])
    .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));
}

/** SVG in Leaflet versteht keine CSS-Variablen — Tokens einmal auflösen. */
export function token(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
