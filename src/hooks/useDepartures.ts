"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "@/i18n/provider";
import type { DeparturesResult } from "@/domain/departure";
import type { TransportMode } from "@/domain/transportModes";

/**
 * Abfahrten einer Haltestelle oder — mit `coord` — aller Haltestellen im
 * Umkreis (für die zusammengelegte Ansicht „nur Start gewählt").
 */
export function useDepartures(
  stopId: string | null,
  coord?: string | null,
  radius = 500,
  limit = 25,
  arrivals = false,
  /** Verkehrsmittel-Filter und Zeit aus der Suchmaske. */
  filters: { modes?: TransportMode[]; date?: string; time?: string } = {},
  /** Automatische Aktualisierung alle 30 s (Schalter im Abfahrtsfenster). */
  autoReload = true,
) {
  const locale = useLocale();
  const key = coord ?? stopId;
  const modesKey = (filters.modes ?? []).join(",");
  return useQuery({
    queryKey: ["departures", locale, key, coord ? radius : null, arrivals, modesKey, filters.date, filters.time, limit],
    enabled: Boolean(key),
    // Schalter aus: kein 30-s-Intervall mehr, die Liste bleibt stehen.
    refetchInterval: autoReload ? 30_000 : false,
    queryFn: async (): Promise<DeparturesResult> => {
      const params = new URLSearchParams({ limit: String(limit), locale });
      // Bei Umkreissuche geht nur `coord` mit — `stop` bleibt leer.
      if (stopId) params.set("stop", stopId);
      if (arrivals) params.set("arrivals", "1");
      if (modesKey && filters.modes && filters.modes.length < 3) params.set("modes", modesKey);
      // Zeit nur senden, wenn eine gewählt ist — sonst gilt „jetzt“ (EFA-Zone).
      if (filters.date) params.set("date", filters.date.replace(/-/g, ""));
      if (filters.time) params.set("time", filters.time.replace(":", ""));
      if (coord) {
        params.set("coord", coord);
        params.set("radius", String(radius));
      }
      const response = await fetch(`/api/departures?${params.toString()}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body?.message ?? "Abfahrten nicht abrufbar");
      return body as DeparturesResult;
    },
  });
}
