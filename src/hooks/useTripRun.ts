"use client";

import { useEffect, useState } from "react";
import type { Departure, TripRun } from "@/domain/departure";

/**
 * Die ganze Fahrt zu einer Abfahrt nachladen (alle Halte plus Fahrspur).
 *
 * Die Abfahrtsliste kennt nur einen Ausschnitt (`prevStopSeq`/`onwardStopSeq`);
 * den vollständigen Verlauf holt `XML_STOPSEQCOORD_REQUEST` über die
 * Fahrtkennung, die in jeder Abfahrt mitkommt.
 *
 * Ohne Kennung (oder bei einem Fehler) bleibt `run` null — die Ansicht fällt
 * dann auf den Ausschnitt zurück, statt leer zu bleiben.
 */
export function useTripRun(departure: Departure | null): TripRun | null {
  const [run, setRun] = useState<TripRun | null>(null);
  const stop = departure?.stopId ?? null;
  const tripKey = departure?.tripKey ?? null;
  const line = departure?.lineStateless ?? null;
  // EFA braucht den Tag: ohne `date` kommt eine leere Halteliste zurück.
  const date = departure?.date?.replaceAll("-", "") ?? null;

  useEffect(() => {
    if (!stop || !tripKey || !line) {
      setRun(null);
      return;
    }
    const controller = new AbortController();
    setRun(null);
    const params = new URLSearchParams({ stop, tripKey, line });
    if (date) params.set("date", date);
    fetch(`/api/trip-run?${params.toString()}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: TripRun | null) => {
        // Abgebrochene Anfragen (Ansicht schon gewechselt) nicht mehr setzen.
        if (data && !controller.signal.aborted) setRun(data);
      })
      .catch(() => {
        /* kein Verlauf: die Ansicht behält den Ausschnitt */
      });
    return () => controller.abort();
  }, [stop, tripKey, line, date]);

  return run;
}
