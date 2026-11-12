import { fetchVehicles } from "@/efa/endpoints/vehicles";
import type { Vehicle } from "@/domain/vehicle";
import { cache, TTL } from "../cache";

/**
 * Fahrzeugpositionen für die Karte.
 *
 * TTL 4 s, nicht 5: der Browser fragt alle 5 s, und mit gleichem TTL träfe
 * jeder zweite Abruf eine gerade abgelaufene Zeile. Die Sekunde Luft lässt
 * parallele Tabs und Geräte denselben Upstream-Abruf teilen.
 */
export async function getVehicles(): Promise<Vehicle[]> {
  return cache.wrap("siri:vm", TTL.vehicles, () => fetchVehicles());
}
