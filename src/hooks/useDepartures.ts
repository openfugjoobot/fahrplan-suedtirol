"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "@/i18n/provider";
import type { DeparturesResult } from "@/domain/departure";
import type { TransportMode } from "@/domain/transportModes";
import { apiGet } from "@/lib/apiClient";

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
      const params: Record<string, string | null> = { limit: String(limit), locale };
      // Bei Umkreissuche geht nur `coord` mit — `stop` bleibt leer.
      if (stopId) params.stop = stopId;
      if (arrivals) params.arrivals = "1";
      if (modesKey && filters.modes && filters.modes.length < 3) params.modes = modesKey;
      // Zeit nur senden, wenn eine gewählt ist — sonst gilt „jetzt“ (EFA-Zone).
      if (filters.date) params.date = filters.date.replace(/-/g, "");
      if (filters.time) params.time = filters.time.replace(":", "");
      if (coord) {
        params.coord = coord;
        params.radius = String(radius);
      }
      return apiGet<DeparturesResult>("/api/departures", params, {
        locale,
        errorKey: "error.departures",
      });
    },
  });
}
