import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Locale } from "./config";
import { getMessages } from "./messages";
import { I18nProvider } from "./provider";

/**
 * Testhilfe: Baum MIT Sprach-Provider (und Query-Client).
 *
 * Standard ist Deutsch, weil die vorhandenen Tests deutsche Beschriftungen
 * pruefen und Deutsch die Sprache ist, in der die App entstanden ist. Wer eine
 * andere Sprache pruefen will, gibt sie mit — die App selbst zeigt ohne
 * Provider Englisch (Rueckfallsprache).
 *
 * Der Query-Client gehoert dazu, weil die Landing Page seit dem 25.12. die
 * Fahrzeuge der Karte abonniert (`useVehicles`) — ohne Provider wirft der
 * Baum „No QueryClient set". Keine Wiederholungen, keine Restzeit: Tests
 * sollen nicht auf Abrufe warten, die jsdom ohnehin nicht beantworten kann.
 */
export function withI18n(node: ReactNode, locale: Locale = "de") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return (
    <QueryClientProvider client={client}>
      <I18nProvider locale={locale} messages={getMessages(locale)}>
        {node}
      </I18nProvider>
    </QueryClientProvider>
  );
}
