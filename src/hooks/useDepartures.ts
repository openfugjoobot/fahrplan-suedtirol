"use client";

import { useQuery } from "@tanstack/react-query";
import type { DeparturesResult } from "@/domain/departure";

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
) {
  const key = coord ?? stopId;
  return useQuery({
    queryKey: ["departures", key, coord ? radius : null, arrivals],
    enabled: Boolean(key),
    refetchInterval: 30_000,
    queryFn: async (): Promise<DeparturesResult> => {
      const params = new URLSearchParams({ stop: stopId ?? coord ?? "", limit: String(limit) });
      if (arrivals) params.set("arrivals", "1");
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
