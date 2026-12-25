import { useEffect, useState } from "react";
import type * as ml from "maplibre-gl";

/**
 * Notnagel, falls `load` ausbleibt (Stilfehler, haengende Ressource): lieber
 * die Karte zeigen als den Platzhalter stehen lassen.
 */
export const FIRST_PAINT_FALLBACK_MS = 6000;

/**
 * Wahr, sobald die Karte da ist — beim ersten `load`-Ereignis.
 *
 * `load` heisst bei MapLibre: Stil geladen und das erste Bild gezeichnet. Ab
 * da gehoert die Flaeche der Karte; weitere Kacheln, Schriften und die
 * App-Quellen (Haltestellen, Route) laufen sichtbar nach. Frueher hing der
 * Platzhalter an `idle` und stand damit Sekunden ueber einer fertigen Karte
 * (gemessen 25.12.) — genau das war zu lang.
 *
 * `idle` bleibt als Rueckfallebene: wird die Karte gebaut, waehrend `load`
 * schon vorbei ist (warmer Cache), kommt `load` nie wieder, `idle` aber
 * sobald nichts mehr offen ist. `dragstart` gibt zusaetzlich frei, sobald
 * jemand die Karte zieht — sie liegt unter dem Platzhalter und laesst sich
 * bedienen, auch wenn man sie noch nicht sieht.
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

    const freigeben = () => setFertig(true);

    map.once("load", freigeben);
    map.once("idle", freigeben);
    map.once("dragstart", freigeben);
    const notnagel = window.setTimeout(freigeben, FIRST_PAINT_FALLBACK_MS);

    return () => {
      map.off("load", freigeben);
      map.off("idle", freigeben);
      map.off("dragstart", freigeben);
      window.clearTimeout(notnagel);
    };
  }, [map]);

  return fertig;
}
