"use client";

import { useMutation } from "@tanstack/react-query";
import type { Connection, ConnectionsResult } from "@/domain/connection";
import type { SearchOptions } from "@/efa/endpoints/tripRequest";

export interface SearchRequest {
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
  if (request.via) params.set("via", request.via);
  if (request.arrival) params.set("arr", "1");
  const options = request.options;
  if (options.routeType && options.routeType !== "leasttime") params.set("routeType", options.routeType);
  if (options.maxChanges != null) params.set("maxChanges", String(options.maxChanges));
  if (options.walkingSpeed && options.walkingSpeed !== "normal") params.set("walkingSpeed", options.walkingSpeed);
  for (const key of ["noStairs", "noEscalators", "noElevators", "lowPlatformOnly", "wheelchair", "bikeTakeAlong", "longDistance"] as const) {
    if (options[key]) params.set(key, "1");
  }
  if (options.modes && options.modes.length > 0 && options.modes.length < 3) {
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

async function loadPage(session: string, requestId: string, direction: "prev" | "next"): Promise<Connection[]> {
  const params = new URLSearchParams({ session, request: requestId, dir: direction });
  const response = await fetch(`/api/connections/page?${params}`);
  const body = await response.json();
  if (!response.ok) throw new Error(body?.message ?? "Weitere Verbindungen fehlgeschlagen");
  return body.connections as Connection[];
}

export function useConnectionSearch() {
  return useMutation({ mutationFn: postSearch });
}

export function useConnectionPage() {
  return useMutation({
    mutationFn: (input: { session: string; requestId: string; direction: "prev" | "next" }) =>
      loadPage(input.session, input.requestId, input.direction),
  });
}
