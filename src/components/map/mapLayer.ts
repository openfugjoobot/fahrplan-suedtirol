import type { MotKind } from "@/components/ui/mot";

/** Kartenstil. */
export type Layer = "standard" | "satellite" | "topographic" | "contrast";
import { motColor, motKind } from "@/components/ui/mot";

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
  topographic: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; OpenStreetMap",
  },
  contrast: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri &copy; OpenStreetMap",
  },
};

/** Ab dieser Zoomstufe werden Haltestellen geladen. */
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

/** EFA liefert "lon,lat"; Leaflet erwartet [lat, lon]. */
export function parseCoords(coords?: string | null): { lat: number; lon: number } | null {
  if (!coords) return null;
  const [lon, lat] = coords.split(",").map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

/** SVG in Leaflet versteht keine CSS-Variablen — Tokens einmal auflösen. */
export function token(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Farbe einer Gattung als konkreter Wert (für Leaflet-SVG). */
export function motColorValue(kind: MotKind): string {
  const value = motColor(kind);
  return value.startsWith("var(") ? token(value.slice(4, -1)) : value;
}

/**
 * Punkt-Icon einer Haltestelle; Farbe zeigt das Verkehrsmittel.
 * Klickziel mindestens 24 px (WCAG 2.2), der sichtbare Punkt bleibt klein.
 */
export function dotIcon(
  L: typeof import("leaflet"),
  hovered: boolean,
  mot?: string,
) {
  const dot = hovered ? 13 : 11;
  const box = 24;
  return L.divIcon({
    className: "stop-dot stop-dot--hit",
    html: `<span style="background:${motColorValue(motKind(mot))};width:${dot}px;height:${dot}px"></span>`,
    iconSize: [box, box],
    iconAnchor: [box / 2, box / 2],
  });
}

/** Zoom auf die Grenzen der Karte begrenzen (Leaflet erlaubt fractional). */
export function clampZoom(map: { getMinZoom(): number; getMaxZoom(): number }, zoom: number): number {
  const min = map.getMinZoom();
  const max = map.getMaxZoom();
  return Math.min(Number.isFinite(max) ? max : zoom, Math.max(Number.isFinite(min) ? min : zoom, zoom));
}
