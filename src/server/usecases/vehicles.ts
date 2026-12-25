import { fetchVehicles } from "@/efa/endpoints/vehicles";
import type { Vehicle } from "@/domain/vehicle";
import { cache, TTL } from "../cache";

/**
 * Fahrzeugpositionen für die Karte.
 * TTL 4 s: kurz genug, dass eine Antwort kaum altert. Der Client fragt alle
 * 30 s; der Cache bündelt nur gleichzeitige Aufrufe (mehrere Tabs, Geräte),
 * er ist keine Sparmaßnahme gegen den Takt.
 */
export async function getVehicles(): Promise<Vehicle[]> {
  return cache.wrap("siri:vm", TTL.vehicles, () => fetchVehicles());
}
