"use client";

import { useQuery } from "@tanstack/react-query";
import type { Locale } from "@/i18n/config";
import { useLocale } from "@/i18n/provider";
import { getMessages as getCatalog } from "@/i18n/messages";
import type { TrafficMessage } from "@/domain/message";
import type { MessageKey } from "@/i18n/messages";

/**
 * Die Abfrage als eigene Funktion, damit die App sie beim Start VORLADEN kann —
 * beim ersten Oeffnen der Meldungen steht die Liste dann meist schon.
 *
 * Die Sprache gehoert in Schluessel UND Aufruf: EFA liefert die Meldungstexte
 * in der Sprache des Aufrufers, und der Cache darf sie nicht vermischen.
 */
export function messagesQuery(locale: Locale) {
  const text = getCatalog(locale);
  return {
    queryKey: ["messages", locale] as const,
    staleTime: 2 * 60_000,
    queryFn: async (): Promise<TrafficMessage[]> => {
      const response = await fetch(`/api/messages?locale=${locale}`);
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body?.message ?? text["error.messages" as MessageKey]);
      }
      return body.items as TrafficMessage[];
    },
  };
}

export function useMessages() {
  return useQuery(messagesQuery(useLocale()));
}
