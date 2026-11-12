import { efaGet } from "../client";
import type { EfaLanguage } from "@/i18n/config";
import { mapVehicleStop, type VehicleStop } from "../mappers/vehicleStop";

/**
 * Halt zu einem `ScheduledStopPoint`-Ref aus dem Fahrzeug-Feed.
 *
 * Der Ref geht unverändert in `name_sf`: EFA akzeptiert beide Schreibweisen
 * (`it:apb:ScheduledStopPoint:…` und `it:22021:…`) bei `type_sf=any`.
 */
export async function fetchVehicleStop(
  ref: string,
  language: EfaLanguage = "de",
): Promise<VehicleStop | null> {
  const result = await efaGet<unknown>("XML_STOPFINDER_REQUEST", {
    language,
    type_sf: "any",
    name_sf: ref,
  });
  if (!result.ok) throw result.error;
  return mapVehicleStop(result.data);
}
