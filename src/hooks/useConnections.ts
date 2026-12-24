"use client";

import { useMutation } from "@tanstack/react-query";
import type { Locale } from "@/i18n/config";
import { useLocale } from "@/i18n/provider";
import type { ConnectionsResult } from "@/domain/connection";
import type { SearchOptions } from "@/domain/searchOptions";
import { apiGet } from "@/lib/apiClient";
import { appendSearchOptions } from "@/lib/searchOptionParams";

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

function toQuery(request: SearchRequest): URLSearchParams {
  const params = new URLSearchParams({
    from: request.from,
    to: request.to,
    date: request.date,
    time: request.time,
  });
  params.set("locale", request.locale ?? "en");
  if (request.via) params.set("via", request.via);
  if (request.arrival) params.set("arr", "1");
  appendSearchOptions(params, request.options);
  return params;
}

async function postSearch(request: SearchRequest): Promise<ConnectionsResult> {
  return apiGet<ConnectionsResult>("/api/connections", toQuery(request), {
    locale: request.locale,
    errorKey: "error.search",
  });
}

export function useConnectionSearch() {
  /*
    Sprache in jede Suche: der Server fragt EFA damit in der Sprache des
    Nutzers ab und antwortet mit den passenden Fehlertexten.
  */
  const locale = useLocale();
  return useMutation({ mutationFn: (request: SearchRequest) => postSearch({ ...request, locale }) });
}

