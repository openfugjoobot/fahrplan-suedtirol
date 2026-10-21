"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Stop } from "@/domain/stop";

async function loadStops(query: string): Promise<Stop[]> {
  const response = await fetch(`/api/stops?q=${encodeURIComponent(query)}`);
  if (!response.ok) return [];
  const body = (await response.json()) as { stops: Stop[] };
  return body.stops;
}

/**
 * Autocomplete ab drei Zeichen, wie im Original. `placeholderData` hält die
 * alten Treffer, solange die neue Anfrage läuft — aber **nur** für denselben
 * Suchbegriff. Sonst blieben beim Weitertippen die Ergebnisse des vorigen
 * Wortes stehen (z. B. „Bozen" → löschen → „Leifers").
 */
const DEBOUNCE_MS = 300;

export function useStops(query: string, enabled: boolean) {
  const trimmed = query.trim();
  // Kurz warten, bevor der Request rausgeht: beim Tippen sonst ein Request
  // pro Buchstabe.
  const [debounced, setDebounced] = useState(trimmed);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(trimmed), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [trimmed]);

  const key = debounced.toLowerCase();
  return useQuery({
    queryKey: ["stops", key],
    queryFn: () => loadStops(debounced),
    enabled: enabled && debounced.length >= 3,
    staleTime: 5 * 60_000,
    placeholderData: (previous, previousQuery) => {
      // Platzhalter nur, wenn derselbe Begriff erneut gefragt wird (Refetch).
      const previousKey = previousQuery?.queryKey?.[1];
      return previousKey === key ? previous : undefined;
    },
  });
}
