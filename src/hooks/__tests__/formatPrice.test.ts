import { describe, expect, test } from "vitest";
import { formatPrice } from "@/hooks/useFares";

/**
 * Preisformat folgt der Sprache.
 *
 * Vorher fest `de-DE`: Auf `/en/timetable` stand „7,00" mit Komma und ohne
 * Waehrung (gemessen 07.12.).
 */
describe("formatPrice", () => {
  test("deutsch: Komma und Symbol hinten", () => {
    expect(formatPrice(7, "de")).toMatch(/7,00\s?€/);
  });

  test("englisch: Punkt und Symbol vorn", () => {
    expect(formatPrice(7, "en")).toMatch(/€\s?7\.00/);
  });

  test("italienisch: Komma", () => {
    expect(formatPrice(7, "it")).toMatch(/7,00\s?€/);
  });

  test("zwei Nachkommastellen auch bei glatten Betraegen", () => {
    expect(formatPrice(0, "de")).toMatch(/0,00/);
  });
});
