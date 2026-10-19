"use client";

import { useQuery } from "@tanstack/react-query";
import type { TrafficMessage } from "@/domain/message";

export function useMessages() {
  return useQuery({
    queryKey: ["messages"],
    staleTime: 2 * 60_000,
    queryFn: async (): Promise<TrafficMessage[]> => {
      const response = await fetch("/api/messages");
      const body = await response.json();
      if (!response.ok) throw new Error(body?.message ?? "Meldungen nicht abrufbar");
      return body.items as TrafficMessage[];
    },
  });
}
