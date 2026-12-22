"use client";

import { useQuery } from "@tanstack/react-query";
import type { Locale } from "@/i18n/config";
import { useLocale } from "@/i18n/provider";
import type { TrafficMessage } from "@/domain/message";
import { apiGet } from "@/lib/apiClient";

/**
 * Die Abfrage als eigene Funktion, damit die App sie beim Start VORLADEN kann —
 * beim ersten Oeffnen der Meldungen steht die Liste dann meist schon.
 *
 * Die Sprache gehoert in Schluessel UND Aufruf: EFA liefert die Meldungstexte
 * in der Sprache des Aufrufers, und der Cache darf sie nicht vermischen.
 */
export function messagesQuery(locale: Locale) {
  return {
    queryKey: ["messages", locale] as const,
    staleTime: 2 * 60_000,
    queryFn: async (): Promise<TrafficMessage[]> => {
      const body = await apiGet<{ items: TrafficMessage[] }>(
        "/api/messages",
        { locale },
        { locale, errorKey: "error.messages" },
      );
      return body.items;
    },
  };
}

export function useMessages() {
  return useQuery(messagesQuery(useLocale()));
}
