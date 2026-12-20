import type { ReactNode } from "react";
import type { Locale } from "./config";
import { getMessages } from "./messages";
import { I18nProvider } from "./provider";

/**
 * Testhilfe: Baum MIT Sprach-Provider.
 *
 * Standard ist Deutsch, weil die vorhandenen Tests deutsche Beschriftungen
 * pruefen und Deutsch die Sprache ist, in der die App entstanden ist. Wer eine
 * andere Sprache pruefen will, gibt sie mit — die App selbst zeigt ohne
 * Provider Englisch (Rueckfallsprache).
 */
export function withI18n(node: ReactNode, locale: Locale = "de") {
  return (
    <I18nProvider locale={locale} messages={getMessages(locale)}>
      {node}
    </I18nProvider>
  );
}
