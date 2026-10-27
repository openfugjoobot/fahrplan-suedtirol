import { efaGet } from "../client";
import type { EfaLanguage } from "@/i18n/config";
import { mapMessages } from "../mappers/addInfo";
import type { TrafficMessage } from "@/domain/message";

/**
 * The reduction flags are mandatory: the trafficMessages page requests them,
 * and without `removeGenericParams` EFA emits a much larger, unfiltered body.
 */
export const AIXML_REDUCTIONS = [
  "removeGenericParams",
  "removeITIncident",
  "removeLastModificationTime",
  "removeSourceSystem",
  "removeCreationTime",
  "removeExpirationTime",
] as const;

export function messageParams(now = new Date()): Record<string, unknown> {
  const pad = (n: number) => String(n).padStart(2, "0");
  const params: Record<string, unknown> = {
    filterPublicationStatus: "current",
    filterOMC: "",
    filterShowStopList: 0,
    filterShowPlaceList: 0,
    filterShowLineList: 0,
    tdLPxx_dateInterval: true,
    itdLPxx_dateDay: now.getDate(),
    // 0-based month, exactly as the shipped Svelte client sends it
    itdLPxx_dateMonth: now.getMonth(),
    itdLPxx_dateYear: now.getFullYear(),
    filterDatePublication: `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()}`,
    filterInfoType: "",
    filterDateValid: "",
  };
  params.AIXMLReduction = [...AIXML_REDUCTIONS];
  params.filterPriority = ["normal", "high", "veryHigh"];
  return params;
}

export async function fetchMessages(language: EfaLanguage = "de"): Promise<TrafficMessage[]> {
  const result = await efaGet<unknown>("XML_ADDINFO_REQUEST", { ...messageParams(), language });
  if (!result.ok) throw result.error;
  return mapMessages(result.data, language);
}
