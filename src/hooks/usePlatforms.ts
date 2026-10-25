"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "@/i18n/provider";
import type { Locale } from "@/i18n/config";
import type { Platform } from "@/domain/stop";

async function loadPlatforms(stopId: string, locale: Locale): Promise<Platform[]> {
  const response = await fetch(
    `/api/stops/${encodeURIComponent(stopId)}/platforms?locale=${locale}`,
  );
  if (!response.ok) return [];
  const body = (await response.json()) as { platforms: Platform[] };
  return body.platforms;
}

/**
 * Steige einer Haltestelle (XML_STOPSTRUCTURE_REQUEST). Wird geladen, wenn eine
 * Haltestelle angetippt ist oder ihre Abfahrten gezeigt werden — die API cached
 * die Antwort eine Stunde, ein zweiter Aufruf kostet also nichts.
 */
export function usePlatforms(stopId: string | null) {
  const locale = useLocale();
  return useQuery({
    queryKey: ["platforms", locale, stopId],
    queryFn: () => loadPlatforms(stopId as string, locale),
    enabled: Boolean(stopId),
    staleTime: 60 * 60_000,
  });
}
