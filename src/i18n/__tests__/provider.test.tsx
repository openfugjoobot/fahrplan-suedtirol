import { describe, expect, test } from "vitest";
import { renderHook } from "@testing-library/react";
import { LOCALES } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { I18nProvider, translate, useLocale, useT } from "@/i18n/provider";
import { withI18n } from "@/i18n/testing";

const wrap = (locale: (typeof LOCALES)[number]) =>
  ({ children }: { children: React.ReactNode }) => withI18n(children, locale);

describe("I18nProvider", () => {
  test("liefert Sprache und Katalog der Sprache", () => {
    const { result } = renderHook(() => [useLocale(), useT()] as const, { wrapper: wrap("it") });
    const [locale, t] = result.current;
    expect(locale).toBe("it");
    expect(t("results.departures")).toBe("Partenze");
  });

  test("setzt Platzhalter ein", () => {
    const { result } = renderHook(() => useT(), { wrapper: wrap("de") });
    expect(result.current("departures.inMinutes", { min: 7 })).toBe("in 7 min");
    expect(result.current("detail.showStops", { count: 3 })).toBe("3 Zwischenhalte anzeigen");
    expect(result.current("results.minutes", { min: 12 })).toBe("12 min");
  });

  test("ohne Provider gilt Englisch als Rückfallsprache", () => {
    const { result } = renderHook(() => [useLocale(), useT()] as const);
    const [locale, t] = result.current;
    expect(locale).toBe("en");
    expect(t("results.departures")).toBe("Departures");
  });

  test("jede Sprache kennt jeden Schlüssel — und keinen leeren", () => {
    /*
      Der Typecheck erzwingt gleiche Schlüssel schon; der Test hält es fest,
      falls jemand einen Katalog ohne Typangabe umbaut.
    */
    const de = Object.keys(getMessages("de")).sort();
    for (const locale of LOCALES) {
      const messages = getMessages(locale);
      expect(Object.keys(messages).sort(), locale).toEqual(de);
      for (const key of de) {
        expect(messages[key as keyof typeof messages], `${locale}.${key}`).toBeTruthy();
      }
    }
  });

  test("translate lässt unbekannte Platzhalter stehen", () => {
    // Besser sichtbar als still leer: fehlt ein Wert, wird der Platzhalter gezeigt.
    expect(translate(getMessages("de"), "departures.inMinutes", {})).toBe("in {min} min");
  });

  test("I18nProvider ohne Inhalt wirft nicht", () => {
    const { result } = renderHook(() => useLocale(), { wrapper: wrap("en") });
    expect(result.current).toBe("en");
  });
});
