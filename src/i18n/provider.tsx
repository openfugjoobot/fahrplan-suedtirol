"use client";

import { createContext, useContext, useMemo } from "react";
import type { Locale } from "./config";
import { getMessages, type MessageKey, type Messages } from "./messages";
import { DEFAULT_LOCALE } from "./config";

/**
 * Text der aktuellen Sprache holen. Getrennt von React, damit auch
 * Hilfsfunktionen ohne Hooks (z. B. Fehlermeldungen aus einem Aufruf) ihn
 * benutzen koennen — sie bekommen den Text dann hereingereicht.
 */
export function translate(
  messages: Messages,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const template = messages[key];
  if (template === undefined) return String(key);
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (treffer, name: string) =>
    name in params ? String(params[name]) : treffer,
  );
}

export type TFunction = (key: MessageKey, params?: Record<string, string | number>) => string;

interface I18nValue {
  locale: Locale;
  messages: Messages;
}

const I18nContext = createContext<I18nValue | null>(null);

/**
 * Sprache und Katalog fuer den Client. Der Server (Layout) setzt beides aus
 * dem URL-Segment — die Sprache steht damit in der Adresse und ist teilbar.
 */
export function I18nProvider({
  locale,
  messages,
  children,
}: I18nValue & { children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, messages }), [locale, messages]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/**
 * Ohne Provider gilt der englische Katalog — die Rueckfallsprache.
 *
 * Bewusst kein Fehler: viele Tests rendern einzelne Komponenten ohne den
 * Baum des Layouts, und in der App liegt der Provider immer darueber (siehe
 * `app/[locale]/layout.tsx`). Ein Test prueft, dass der Provider die Sprache
 * tatsaechlich umschaltet — sonst wuerde der Rueckfall genau das verdecken.
 */
function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  return value ?? { locale: DEFAULT_LOCALE, messages: getMessages(DEFAULT_LOCALE) };
}

/** Aktuelle Sprache — fuer API-Aufrufe (EFA-Sprache) und Datumsformate. */
export function useLocale(): Locale {
  return useI18n().locale;
}

/** Uebersetzungsfunktion: `t("results.minutes", { min: 12 })`. */
export function useT(): TFunction {
  const { messages } = useI18n();
  return useMemo(() => (key, params) => translate(messages, key, params), [messages]);
}
