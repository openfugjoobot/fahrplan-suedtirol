"use client";

import { useQuery } from "@tanstack/react-query";
import type { Locale } from "@/i18n/config";
import { useLocale } from "@/i18n/provider";
import type { Vehicle } from "@/domain/vehicle";
import { apiGet } from "@/lib/apiClient";

/**
 * Takt der Karte: 30 s.
 *
 * Der SIRI-Feed liefert die Positionen nicht feiner; häufiger zu fragen kostet
 * nur Anfragen (und Statistik), ohne dass der Bus genauer steht. Beim Öffnen
 * der Karte wird sofort geladen, danach im 30-Sekunden-Takt.
 */
export const VEHICLE_POLL_MS = 30_000;

async function loadVehicles(locale: Locale): Promise<Vehicle[]> {
  const body = await apiGet<{ vehicles: Vehicle[] }>(
    "/api/vehicles",
    { locale },
    { locale, cache: "no-store" },
  );
  return body.vehicles;
}

/**
 * Fahrzeugpositionen, alle 30 s.
 * `staleTime: 0`: jeder Tick ist eine neue Aussage, nichts ist 30 s lang gültig.
 * `refetchIntervalInBackground: false`: im Hintergrund-Tab pausiert der Abruf
 * (Vercel-Egress, Akku); beim Zurückkommen holt React Query sofort.
 * Bei einem Fehler bleiben die letzten Daten stehen — React Query behält
 * `data`, `isError` sagt, dass sie alt sind. Die Karte würde sonst bei jedem
 * Aussetzer leer blitzen.
 */
export function useVehicles(enabled: boolean) {
  const locale = useLocale();
  return useQuery({
    queryKey: ["vehicles", locale],
    queryFn: () => loadVehicles(locale),
    enabled,
    staleTime: 0,
    // Die Positionen sind nach 30 s alt; ein alter Stand darf kurz sichtbar
    // bleiben, statt die Karte leer blinken zu lassen.
    placeholderData: (previous) => previous,
    refetchInterval: VEHICLE_POLL_MS,
    refetchIntervalInBackground: false,
    retry: 1,
  });
}
