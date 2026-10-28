/**
 * Geometrie der Kartenbewegung: wo der sichtbare Streifen liegt und wie die
 * Karte dorthin faehrt.
 *
 * Eigene Datei, weil das nichts mit der Karten-Oberflaeche zu tun hat: reine
 * Rechnung auf Leaflet-Objekten, ohne React und ohne Zustand.
 */
import type { Map as LeafletMap } from "leaflet";
import { clampZoom } from "./mapLayer";
import { SEL } from "@/lib/sheetMarkers";

/**
 * Sichtbarer Streifen der Karte: oben unter der Suchmaske, unten ueber dem
 * Sheet. Alles dazwischen ist Karte, alles darueber und darunter verdeckt.
 */
export function visibleStrip(map: LeafletMap): { top: number; bottom: number } {
  const box = map.getContainer().getBoundingClientRect();
  const mask = document.querySelector("form[data-search-form]");
  const maskBottom = mask ? mask.getBoundingClientRect().bottom : box.top;
  /*
    UNTERKANTE des hoechsten Sheets nehmen, nicht die Oberkante des ersten.
    Mit `querySelector` traf es das Detail-Sheet, das im Stapel HINTER der
    Ergebnisliste liegt — dessen Oberkante sitzt weiter unten, also rechnete
    der Streifen zu kurz und die Route klebte am unteren Rand.
  */
  const sheets = [...document.querySelectorAll<HTMLElement>(SEL.dragSheet)];
  const sheetTop = sheets.length
    ? Math.min(...sheets.map((el) => el.getBoundingClientRect().top))
    : box.bottom;
  const top = Math.max(0, Math.round(maskBottom - box.top) + 12);
  const bottom = Math.max(top + 40, Math.round(Math.min(sheetTop, box.bottom) - box.top));
  return { top, bottom };
}

/** Fahrverhalten automatischer Bewegungen — kurz und leicht einlaufend. */
export const FLY = { duration: 0.75, easeLinearity: 0.2 } as const;

/**
 * Flugdauer abhaengig von der Strecke.
 *
 * Ein Sprung ueber mehrere Zoomstufen in 0,75 s wirkt wie ein Ruck — die Karte
 * rast an Orten vorbei, ohne dass das Auge folgen kann. Bei grossen Spruengen
 * faehrt sie deshalb laenger, bei kleinen bleibt es flott.
 *
 *   0–1 Stufe: 0,75 s (unveraendert)
 *   ab 1 Stufe: +0,15 s je Stufe, hoechstens 1,5 s
 */
export function flyDuration(zoomDelta: number): number {
  const stufen = Math.max(0, Math.abs(zoomDelta) - 1);
  return Math.min(0.75 + stufen * 0.15, 1.5);
}

/**
 * Wie nah eine Verbindung herangezoomt werden darf.
 *
 * `fitBounds` ohne Grenze faehrt bei kurzen Strecken (Stadtfahrt) bis Zoom
 * 17–18 — die Route fuellt dann den Bildschirm, und man sieht nicht mehr, wo
 * sie liegt. 13 zeigt die Strecke mit Umgebung: bei Neumarkt–Bozen sind das
 * rund 20 km Breite, genug fuer den Zusammenhang.
 * Einzelfokus auf eine Etappe darf naeher: dort ist der Abschnitt das Ziel.
 */
export const ROUTE_MAX_ZOOM = 13;
export const LEG_MAX_ZOOM = 16;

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
  zoom: number | null,
  strip: { top: number; bottom: number },
  targetX: number,
): void {
  const size = map.getSize();
  /*
    `null` heisst: Zoomstufe behalten, nur verschieben. Fuer den eigenen
    Standort und einen getippten Kartenpunkt ist das die richtige Geste — der
    Nutzer hat eine Stufe eingestellt, und ein Sprung auf 15 nimmt ihm die
    Umgebung weg, die er gerade ansieht.
  */
  const targetZoom = zoom == null ? map.getZoom() : clampZoom(map, zoom);
  const targetY = strip.top + (strip.bottom - strip.top) / 2;
  const projected = map.project([coords.lat, coords.lon], targetZoom);
  const center = map.unproject(
    projected.subtract([targetX - size.x / 2, targetY - size.y / 2]),
    targetZoom,
  );
  map.stop();
  if (reducedMotion()) {
    map.setView(center, targetZoom, { animate: false });
    return;
  }
  /* Dauer nach der Sprungweite: grosse Spruenge fahren laenger. */
  const dauer = flyDuration(targetZoom - map.getZoom());
  map.flyTo(center, targetZoom, { ...FLY, duration: dauer });
}

/** Punkt in einer Spanne halten. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}
