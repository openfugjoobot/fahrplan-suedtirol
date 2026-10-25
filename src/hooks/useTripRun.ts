"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/provider";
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
  const locale = useLocale();
  const [run, setRun] = useState<TripRun | null>(null);
  const stop = departure?.stopId ?? null;
  const tripKey = departure?.tripKey ?? null;
  const line = departure?.lineStateless ?? null;
  /*
    EFA braucht Datum UND Uhrzeit der Abfahrt. Nachgemessen (25.10.): nur mit
    Datum kommt bei heutigem Fahrplan oft eine leere Halteliste zurueck, und
    selbst wenn Halte kommen, fehlt die Fahrspur; mit der Planzeit sind beide
    da. Die Zeit lokalisierte die Fahrt innerhalb des Tages.
  */
  const date = departure?.date?.replaceAll("-", "") ?? null;
  const time = (departure?.planned ?? departure?.realtime ?? "").replace(":", "") || null;

  useEffect(() => {
    if (!stop || !tripKey || !line) {
      setRun(null);
      return;
    }
    const controller = new AbortController();
    setRun(null);
    const params = new URLSearchParams({ stop, tripKey, line, locale });
    if (date) params.set("date", date);
    if (time) params.set("time", time);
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
  }, [stop, tripKey, line, date, time, locale]);

  return run;
}
