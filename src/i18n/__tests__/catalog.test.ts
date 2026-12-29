import { describe, expect, it } from "vitest";
import { MESSAGES } from "../messages";
import { LOCALES } from "../config";

/*
  Wächter über die drei Sprachkataloge.

  Er löst `contentParity.test.ts` ab: der verglich die TS-Kataloge mit
  `shared/content/*.json`. Diese JSON-Dateien sind mit dem Native-Neubau
  entfallen, die Prüfung bleibt — nur direkt an der Quelle.

  Die **gleichen Schlüssel** braucht hier niemand zu prüfen: `Messages` ist aus
  dem deutschen Katalog abgeleitet, ein fehlender Schlüssel in `it.ts` oder
  `en.ts` ist ein Typfehler und bricht `tsc`. Was der Typcheck nicht sieht,
  steht hier: leere Texte und auseinandergelaufene Platzhalter.
*/

const PLATZHALTER = /\{(\w+)\}/g;

function platzhalter(text: string): string[] {
  return [...text.matchAll(PLATZHALTER)].map((treffer) => treffer[1] ?? "").sort();
}

describe("Sprachkataloge", () => {
  it("hat in keiner Sprache einen leeren Text", () => {
    const leer: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, text] of Object.entries(MESSAGES[locale])) {
        if (typeof text !== "string" || text.trim() === "") leer.push(`${locale}:${key}`);
      }
    }
    expect(leer).toEqual([]);
  });

  it("setzt in jeder Sprache dieselben Platzhalter", () => {
    /*
      Ein Text mit `{min}`, dessen Übersetzung `{minutes}` schreibt, zeigt dem
      Nutzer den Platzhalter im Klartext oder verliert die Zahl. Der Typcheck
      merkt davon nichts — beide sind Strings.
    */
    const abweichend: string[] = [];
    for (const [key, deutsch] of Object.entries(MESSAGES.de)) {
      const erwartet = platzhalter(deutsch);
      for (const locale of LOCALES) {
        if (locale === "de") continue;
        const text = MESSAGES[locale][key as keyof typeof MESSAGES.de];
        const tatsaechlich = platzhalter(text);
        if (erwartet.join(",") !== tatsaechlich.join(",")) {
          abweichend.push(
            `${locale}:${key} — de [${erwartet.join(",")}] vs ${locale} [${tatsaechlich.join(",")}]`,
          );
        }
      }
    }
    expect(abweichend).toEqual([]);
  });
});
