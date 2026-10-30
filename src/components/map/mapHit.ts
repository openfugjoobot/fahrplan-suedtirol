/**
 * Was ein Klick auf die Karte getroffen hat — die Antwort der Karte selbst.
 *
 * Warum es das gibt: seit der MapLibre-Umstellung malt die Karte in WebGL.
 * Haltestellen und Cluster sind keine DOM-Knoten mehr, `document.querySelector
 * (".stop-dot")` findet nichts. Ein Test, der „irgendwohin" klickt und auf ein
 * Popover hofft, ist Blindflug: auf Desktop trifft ein Raster von 20–25 px die
 * rund 7 px grossen Halte praktisch nie, und jeder Fehlklick setzt einen
 * Kartenpunkt und oeffnet die Suche (gemessen 30.10.: 111 Versuche, kein
 * Treffer).
 *
 * Deshalb fragt die Karte nach jedem Klick, was sie gefunden hat, und meldet es
 * ueber `onPointClick`. Das ist keine Test-Hintertuer: es ist die Auskunft
 * „hier lag ein Halt / ein Cluster / nichts", die auch ein spaeterer Aufrufer
 * brauchen kann (z. B. eine eigene Auswahl-Logik).
 */
export interface MapHit {
  /** Klickpunkt in Bildschirmpixeln relativ zur Karte. */
  point: { x: number; y: number };
  /** Haltestellen-IDs im Treffer-Rechteck (leer, wenn nichts lag). */
  stops: string[];
  /** Cluster-ID, falls ein Cluster getroffen wurde. */
  clusterId: number | null;
  /** Die erste getroffene Haltestelle in voller Form, sonst null. */
  stop: { id: string; name: string; lat: number; lon: number } | null;
}

/** Kurzform fuer Tests: lag an diesem Punkt ueberhaupt ein Halt? */
export function hitStops(hit: MapHit | null | undefined): boolean {
  return Boolean(hit && hit.stops.length > 0);
}
