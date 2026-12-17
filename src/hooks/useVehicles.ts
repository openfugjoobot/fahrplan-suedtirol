"use client";

import { useQuery } from "@tanstack/react-query";
import type { Locale } from "@/i18n/config";
import { useLocale } from "@/i18n/provider";
import type { Vehicle } from "@/domain/vehicle";

/** Takt der Karte: Vorgabe 5 s (Ivan). */
export const VEHICLE_POLL_MS = 5_000;

async function loadVehicles(locale: Locale): Promise<Vehicle[]> {
  const response = await fetch(`/api/vehicles?locale=${locale}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`vehicles ${response.status}`);
  const body = (await response.json()) as { vehicles: Vehicle[] };
  return body.vehicles;
}

/**
 * Fahrzeugpositionen, alle 5 s.
 *
 * `staleTime: 0`: jeder Tick ist eine neue Aussage, nichts ist 5 s lang gültig.
 * `refetchIntervalInBackground: false`: im Hintergrund-Tab pausiert der Abruf
 * (Vercel-Egress, Akku); beim Zurückkommen holt React Query sofort.
 *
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
    // Die Positionen sind nach 5 s alt; ein alter Stand darf kurz sichtbar
    // bleiben, statt die Karte leer blinken zu lassen.
    placeholderData: (previous) => previous,
    refetchInterval: VEHICLE_POLL_MS,
    refetchIntervalInBackground: false,
    retry: 1,
  });
}
