import { efaGet } from "../client";
import type { EfaLanguage } from "@/i18n/config";
import { mapPlatforms } from "../mappers/stopStructure";
import type { Platform } from "@/domain/stop";

export async function fetchPlatforms(stopId: string, language: EfaLanguage = "de"): Promise<Platform[]> {
  const result = await efaGet<unknown>("XML_STOPSTRUCTURE_REQUEST", {
    language,
    sSStopNr: stopId,
    sSESM: true,
    sSFEA: true,
    sSInclSL: false,
    sSInclSP: true,
  });
  if (!result.ok) throw result.error;
  return mapPlatforms(result.data);
}
