"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/provider";
import type { Departure, TripRun } from "@/domain/departure";

/** Ergebnis von `useTripRun`: die Fahrt (oder `null`) und ob das Laden scheiterte. */
export interface TripRunResult {
  run: TripRun | null;
  /** `true`, wenn die letzte Anfrage fehlschlug (Antwort nicht ok oder Netzfehler). */
  isError: boolean;
}

/**
 * Die ganze Fahrt zu einer Abfahrt nachladen (alle Halte plus Fahrspur).
 *
 * Die Abfahrtsliste kennt nur einen Ausschnitt (`prevStopSeq`/`onwardStopSeq`);
 * den vollständigen Verlauf holt `XML_STOPSEQCOORD_REQUEST` über die
 * Fahrtkennung, die in jeder Abfahrt mitkommt.
 *
 * Ohne Kennung (oder bei einem Fehler) bleibt `run` null — die Ansicht fällt
 * dann auf den Ausschnitt zurück, statt leer zu bleiben. `isError` sagt dem
 * Aufrufer, dass der Rückfall ein Fehlerfall ist und nicht „es gibt keinen
 * Verlauf".
 */
export function useTripRun(departure: Departure | null): TripRunResult {
  const locale = useLocale();
  const [run, setRun] = useState<TripRun | null>(null);
  const [isError, setIsError] = useState(false);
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
      setIsError(false);
      return;
    }
    const controller = new AbortController();
    setRun(null);
    setIsError(false);
    const params = new URLSearchParams({ stop, tripKey, line, locale });
    if (date) params.set("date", date);
    if (time) params.set("time", time);
    fetch(`/api/trip-run?${params.toString()}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`trip-run: HTTP ${response.status}`);
        return response.json() as Promise<TripRun | null>;
      })
      .then((data: TripRun | null) => {
        // Abgebrochene Anfragen (Ansicht schon gewechselt) nicht mehr setzen.
        if (controller.signal.aborted) return;
        if (data) {
          setRun(data);
          setIsError(false);
        }
      })
      .catch(() => {
        /* kein Verlauf: die Ansicht behält den Ausschnitt */
        if (!controller.signal.aborted) setIsError(true);
      });
    return () => controller.abort();
  }, [stop, tripKey, line, date, time, locale]);

  return { run, isError };
}
