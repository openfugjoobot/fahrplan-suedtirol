"use client";

import { useMutation } from "@tanstack/react-query";
import type { Locale } from "@/i18n/config";
import { useLocale } from "@/i18n/provider";
import type { ConnectionsResult } from "@/domain/connection";
import type { SearchOptions } from "@/efa/endpoints/tripRequest";

export interface SearchRequest {
  /** Sprache des Nutzers fuer EFA und Fehlertexte. */
  locale?: Locale;
  from: string;
  to: string;
  via?: string | null;
  date: string;
  time: string;
  arrival: boolean;
  options: SearchOptions;
}

function toQuery(request: SearchRequest): string {
  const params = new URLSearchParams({
    from: request.from,
    to: request.to,
    date: request.date,
    time: request.time,
  });
  params.set("locale", request.locale ?? "en");
  if (request.via) params.set("via", request.via);
  if (request.arrival) params.set("arr", "1");
  const options = request.options;
  if (options.routeType && options.routeType !== "leasttime") params.set("routeType", options.routeType);
  if (options.maxChanges != null) params.set("maxChanges", String(options.maxChanges));
  if (options.walkingSpeed && options.walkingSpeed !== "normal") params.set("walkingSpeed", options.walkingSpeed);
  for (const key of ["noStairs", "noEscalators", "noElevators", "lowPlatformOnly", "wheelchair", "bikeTakeAlong", "longDistance"] as const) {
    if (options[key]) params.set(key, "1");
  }
  if (options.modes && options.modes.length > 0) {
    params.set("modes", options.modes.join(","));
  }
  return params.toString();
}

async function postSearch(request: SearchRequest): Promise<ConnectionsResult> {
  const response = await fetch(`/api/connections?${toQuery(request)}`);
  const body = await response.json();
  if (!response.ok) throw new Error(body?.message ?? "Suche fehlgeschlagen");
  return body as ConnectionsResult;
}

export function useConnectionSearch() {
  /*
    Sprache in jede Suche: der Server fragt EFA damit in der Sprache des
    Nutzers ab und antwortet mit den passenden Fehlertexten.
  */
  const locale = useLocale();
  return useMutation({ mutationFn: (request: SearchRequest) => postSearch({ ...request, locale }) });
}

