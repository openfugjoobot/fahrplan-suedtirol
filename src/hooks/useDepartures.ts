"use client";

import { useQuery } from "@tanstack/react-query";
import type { DeparturesResult } from "@/domain/departure";

/** The monitor refreshes every 30 s, matching the prototype's behaviour. */
export function useDepartures(stopId: string | null) {
  return useQuery({
    queryKey: ["departures", stopId],
    enabled: Boolean(stopId),
    refetchInterval: 30_000,
    queryFn: async (): Promise<DeparturesResult> => {
      const response = await fetch(`/api/departures?stop=${encodeURIComponent(stopId!)}&limit=25`);
      const body = await response.json();
      if (!response.ok) throw new Error(body?.message ?? "Abfahrten nicht abrufbar");
      return body as DeparturesResult;
    },
  });
}
