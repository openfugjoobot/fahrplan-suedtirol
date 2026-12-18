/** Kartenstil. */
export type Layer = "standard" | "satellite" | "contrast";

/** Kartenstile: Kachel-URL und Attribution je Ebene. */
export const LAYERS: Record<Layer, { url: string; attribution: string }> = {
  standard: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; OpenStreetMap",
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; Maxar",
  },
  contrast: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; OpenStreetMap",
  },
};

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
