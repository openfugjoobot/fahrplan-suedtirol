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
/**
 * Ab dieser Zoomstufe erscheinen die Halte INNERHALB der gezeigten Fahrt.
 * Weiter heraus liegen Dutzende Punkte auf der Linie und machen die Route
 * unleserlich — dann genuegt der Verlauf selbst.
 */
export const ZWISCHENHALTE_ZOOM = 13;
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

/**
 * Ebenen für Linienverläufe.
 *
 * Vorher lag jede Route im Pane `route` (z 420) — also UNTER den Haltestellen
 * (630) und den Clustern. Auf dichten Karten verschwand der Verlauf dadurch
 * hinter grauen Punkten, obwohl er die Hauptinformation war.
 *
 * Jetzt drei Ebenen über den Clustern (710) und unter dem Popover (700 wird
 * NICHT überschritten — es bleibt obenauf):
 *   linien-rand  712  weiße Umrandung (breiter, liegt unter der Farbe)
 *   linien       714  die farbige Linie
 *   linien-halte 716  Halte einer Fahrt (Zwischenhalte, Endpunkte)
 *
 * Getrennte Ebenen für Rand und Farbe: lägen beide in derselben, entscheidet
 * die DOM-Reihenfolge — der Rand der nächsten Linie konnte die Farbe der
 * vorigen überdecken.
 */
export const LINE_PANE_OUTLINE = "lineOutline";
export const LINE_PANE = "line";
export const LINE_PANE_STOPS = "lineStops";
export const LINE_Z_OUTLINE = 712;
export const LINE_Z = 714;
export const LINE_Z_STOPS = 716;

/** SVG in Leaflet versteht keine CSS-Variablen — Tokens einmal auflösen. */
export function token(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Optik eines Halts INNERHALB einer Fahrt — EINE Definition fuer beide
 * Ansichten (Fahrzeugverlauf bei Abfahrten und Verbindung aus dem
 * Trip-Request).
 *
 * Genau wie in den Verbindungsdetails, wenn man die Halte aufklappt: ein
 * kleiner Punkt mit gedaempftem Rand und hellem Kern. Bewusst neutral — die
 * Farbe der Linie sagt, was gefahren und was noch offen ist; die Halte selbst
 * wuerden sonst als farbige Punktreihe die Karte beherrschen.
 */
export function zwischenhaltStil() {
  return {
    radius: 3,
    weight: 2,
    color: token("--ink-muted"),
    fillColor: token("--surface"),
    fillOpacity: 1,
    interactive: false,
  };
}

/**
 * Eine Linie mit weisser Umrandung. Auf dunklen Karten verschwindet sonst so
 * manche Linienfarbe im Untergrund; der Rand trennt sie ab.
 *
 * Zuerst die breitere weisse Linie zeichnen, darueber die farbige — andersherum
 * verdeckt sie den Rand. Die Umrandung erbt den Strichmuster-Verlauf, damit
 * ein gestrichelter Fussweg nicht auf einer durchgezogenen weissen Linie liegt.
 */
export function linienStile(options: {
  color: string;
  weight: number;
  opacity?: number;
  dashArray?: string;
}) {
  return {
    umrandung: {
      pane: LINE_PANE_OUTLINE,
      // Der Farbwert steht im Token (src/styles/tokens.css) — kein Rohwert in
      // einer Komponente, und in beiden Themes derselbe.
      color: token("--map-line-outline"),
      weight: options.weight + 3,
      opacity: 0.75,
      lineCap: "round" as const,
      interactive: false,
      ...(options.dashArray ? { dashArray: options.dashArray } : {}),
    },
    linie: { pane: LINE_PANE, lineCap: "round" as const, ...options },
  };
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
