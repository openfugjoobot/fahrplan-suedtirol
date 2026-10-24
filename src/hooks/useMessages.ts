"use client";

import { useQuery } from "@tanstack/react-query";
import type { TrafficMessage } from "@/domain/message";

/**
 * Die Abfrage als eigene Definition, damit die App sie beim Start VORLADEN
 * kann — beim ersten Oeffnen der Meldungen steht die Liste dann meist schon.
 */
export const messagesQuery = {
  queryKey: ["messages"] as const,
  staleTime: 2 * 60_000,
  queryFn: async (): Promise<TrafficMessage[]> => {
    const response = await fetch("/api/messages");
    const body = await response.json();
    if (!response.ok) throw new Error(body?.message ?? "Meldungen nicht abrufbar");
    return body.items as TrafficMessage[];
  },
};

export function useMessages() {
  return useQuery(messagesQuery);
}
