"use client";

import { useQuery } from "@tanstack/react-query";
import type { Stop } from "@/domain/stop";

async function loadStops(query: string): Promise<Stop[]> {
  const response = await fetch(`/api/stops?q=${encodeURIComponent(query)}`);
  if (!response.ok) return [];
  const body = (await response.json()) as { stops: Stop[] };
  return body.stops;
}

/** Autocomplete query: only fires from three characters, like the original. */
export function useStops(query: string, enabled: boolean) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: ["stops", trimmed.toLowerCase()],
    queryFn: () => loadStops(trimmed),
    enabled: enabled && trimmed.length >= 3,
    staleTime: 5 * 60_000,
    placeholderData: (previous) => previous,
  });
}
