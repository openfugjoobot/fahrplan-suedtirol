"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/provider";
import type { Locale } from "@/i18n/config";
import { useQuery } from "@tanstack/react-query";
import type { Stop } from "@/domain/stop";
import { apiGet } from "@/lib/apiClient";

async function loadStops(query: string, locale: Locale): Promise<Stop[]> {
  const body = await apiGet<{ stops: Stop[] }>("/api/stops", { q: query, locale }, { locale });
  return body.stops;
}

/**
 * Autocomplete ab drei Zeichen, wie im Original. `placeholderData` hält die
 * alten Treffer, solange die neue Anfrage läuft — aber **nur** für denselben
 * Suchbegriff. Sonst blieben beim Weitertippen die Ergebnisse des vorigen
 * Wortes stehen (z. B. „Bozen" → löschen → „Leifers").
 */
const DEBOUNCE_MS = 300;

/**
 * Ab wie vielen Zeichen EFA ueberhaupt sucht. Unterhalb dieser Grenze gibt es
 * keine Vorschlaege — die List darf dann auch nicht als leerer Kasten
 * aufziehen (siehe `StopCombobox`).
 */
export const MIN_STOP_QUERY = 3;

export function useStops(query: string, enabled: boolean) {
  const locale = useLocale();
  const trimmed = query.trim();
  // Kurz warten, bevor der Request rausgeht: beim Tippen sonst ein Request
  // pro Buchstabe.
  const [debounced, setDebounced] = useState(trimmed);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(trimmed), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [trimmed]);

  const key = debounced.toLowerCase();
  const abfrage = useQuery({
    queryKey: ["stops", locale, key],
    queryFn: () => loadStops(debounced, locale),
    enabled: enabled && debounced.length >= MIN_STOP_QUERY,
    staleTime: 5 * 60_000,
    placeholderData: (previous, previousQuery) => {
      // Platzhalter nur, wenn derselbe Begriff erneut gefragt wird (Refetch).
      // queryKey: ["stops", locale, key] — Index 2 ist der Suchbegriff.
      const previousKey = previousQuery?.queryKey?.[2];
      return previousKey === key ? previous : undefined;
    },
  });
  /*
    Der Begriff, fuer den die Treffer gelten (nach dem Debounce). Die Ansicht
    braucht ihn, um „Keine Haltestelle gefunden" nicht schon in den 300 ms
    anzuzeigen, in denen die Anfrage noch gar nicht raus ist.
  */
  return { ...abfrage, suchbegriff: debounced };
}
