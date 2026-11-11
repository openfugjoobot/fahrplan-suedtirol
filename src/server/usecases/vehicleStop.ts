import type { VehicleStop } from "@/efa/mappers/vehicleStop";
import { fetchVehicleStop } from "@/efa/endpoints/vehicleStop";
import { efaLanguage, type Locale } from "@/i18n/config";
import { cache, TTL } from "../cache";

/**
 * Halt zu einem Stop-Ref. Lang gecacht wie die Haltestellensuche: der Ref
 * gehört zu einer Haltestelle, die sich nicht im Sekundentakt ändert. Das
 * Popup fragt höchstens einmal je gesehenem Halt.
 */
export async function getVehicleStop(
  ref: string,
  locale: Locale = "en",
): Promise<VehicleStop | null> {
  const normalized = ref.trim();
  if (!normalized) return null;
  return cache.wrap(`vstop:v1:${locale}:${normalized}`, TTL.stops, () =>
    fetchVehicleStop(normalized, efaLanguage(locale)),
  );
}
