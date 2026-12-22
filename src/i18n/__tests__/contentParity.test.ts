import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// `it` heisst auch die Testfunktion — daher die Umbenennung.
import { de as katalogDe } from "../messages/de";
import { it as katalogIt } from "../messages/it";
import { en as katalogEn } from "../messages/en";
import type { Locale } from "../config";

/**
 * Die Texte stehen seit 22.12. an ZWEI Stellen: `shared/content/<locale>.json`
 * ist die gemeinsame Quelle für Web, Android und iOS, `src/i18n/messages/*.ts`
 * das, was die App tatsächlich lädt. Ein Generator existiert noch nicht.
 *
 * Bis dahin hält dieser Test beide Seiten deckungsgleich — sonst ändert
 * jemand einen Text an einer Stelle, und die App zeigt weiter den alten,
 * ohne dass irgendetwas fehlschlägt. Verglichen wird der geladene Katalog
 * (kein Parsen von Quelltext), damit auch Anführungszeichen und Umlaute
 * exakt stimmen.
 *
 * Fällt der Test, ist die Frage nicht „welcher Wert ist richtig", sondern
 * „warum wurde nur eine Seite geändert".
 */
const KATALOGE: Record<Locale, Record<string, string>> = {
  de: katalogDe,
  it: katalogIt,
  en: katalogEn,
};

function jsonLesen(locale: Locale): Record<string, string> {
  const pfad = join(__dirname, "../../../shared/content", `${locale}.json`);
  return JSON.parse(readFileSync(pfad, "utf8")) as Record<string, string>;
}

describe("Texte: gemeinsame Quelle und App-Katalog", () => {
  for (const locale of ["de", "it", "en"] as const) {
    it(`${locale}.json und messages/${locale}.ts sind deckungsgleich`, () => {
      expect(jsonLesen(locale)).toEqual(KATALOGE[locale]);
    });
  }

  it("hat in allen drei Sprachen dieselben Schlüssel", () => {
    // Das erzwingt auch der Typ von `Messages`; hier steht es noch einmal für
    // die JSON-Seite, die kein Typsystem kennt.
    const deKeys = Object.keys(jsonLesen("de")).sort();
    expect(Object.keys(jsonLesen("it")).sort()).toEqual(deKeys);
    expect(Object.keys(jsonLesen("en")).sort()).toEqual(deKeys);
  });

  it("hat keine leeren Texte", () => {
    for (const locale of ["de", "it", "en"] as const) {
      for (const [key, wert] of Object.entries(jsonLesen(locale))) {
        expect(wert.trim(), `${locale}: ${key} ist leer`).not.toBe("");
      }
    }
  });
});
