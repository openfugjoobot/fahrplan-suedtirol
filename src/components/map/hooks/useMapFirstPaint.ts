import { useEffect, useState } from "react";
import type * as ml from "maplibre-gl";

/**
 * Notnagel, falls `idle` ausbleibt: eine Kachel, die nie antwortet, wuerde den
 * Platzhalter sonst dauerhaft stehen lassen. Nach dieser Zeit zeigen wir, was
 * die Karte bis dahin gezeichnet hat.
 */
export const FIRST_PAINT_FALLBACK_MS = 8000;

/**
 * Wahr, sobald die Karte das erste Mal fertig gezeichnet ist.
 *
 * Warum nicht `load`: `load` feuert, sobald der Stil steht und das erste Bild
 * gezeichnet ist — die Basemap-Kacheln fehlen dann noch. Gemessen am 25.12.
 * stand die Kartenflaeche danach noch 2,4 s (Desktop) bzw. ~4 s (Handy, kalt)
 * leer da; genau diese Luecke sah nach „Karte laedt nicht" aus. `idle` kommt
 * erst, wenn nichts mehr nachzuladen ist — also mit Strassenbild.
 *
 * Der Schalter bleibt danach an: ein Stilwechsel (`setStyle`) baut zwar neu
 * auf, soll aber keinen zweiten Ladezustand ueber die Karte legen.
 */
export function useMapFirstPaint(map: ml.Map | null): boolean {
  const [fertig, setFertig] = useState(false);

  useEffect(() => {
    if (!map) return;
    // Schneller Fall (Cache, warmer Start): gar kein Platzhalter.
    if (map.loaded()) {
      setFertig(true);
      return;
    }

    const melden = () => setFertig(true);
    map.once("idle", melden);
    /*
      Wer die Karte schon zieht, will sie sehen — der Platzhalter nimmt keine
      Klicks weg (`pointer-events: none`), die Karte bewegt sich also im
      Verborgenen. `dragstart` kommt nur von einer Geste, nicht von einer
      Kamera-Fahrt des Fokus.
    */
    map.once("dragstart", melden);
    const notnagel = window.setTimeout(melden, FIRST_PAINT_FALLBACK_MS);
    return () => {
      map.off("idle", melden);
      map.off("dragstart", melden);
      window.clearTimeout(notnagel);
    };
  }, [map]);

  return fertig;
}
