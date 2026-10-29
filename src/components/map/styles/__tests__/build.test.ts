import { describe, expect, it } from "vitest";

import { vectorStyle } from "../build";

/**
 * Regressionstests fuer den Ortsnamen-Filter.
 *
 * Der Bug war still: die Karte meldete „bereit”, zeigte aber keine Ortsnamen.
 * Vier Reparaturversuche (Filter, text-size, text-field-case, minzoom) haben
 * jeweils etwas anderes kaputt gemacht — hier steht, was am Ende gilt.
 */
describe("vectorStyle", () => {
  const style = vectorStyle({ name: "standard", lang: "de" });
  const locality = style.layers.find((l) => l.id === "places_locality");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layout = (locality as any)?.layout ?? {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filter = (locality as any)?.filter;

  it("haelt das text-field der Vorlage unangetastet", () => {
    expect(locality).toBeDefined();
    expect(layout["text-field"]).toBeDefined();
    expect(layout["text-field"]).not.toBe("");
    // Kein Rang-Gate im text-field: die Vorlage formatiert Doppelnamen ueber
    // `format`, und `format` innerhalb eines `case` verwirft MapLibre still.
    expect(JSON.stringify(layout["text-field"])).not.toContain("population_rank");
  });

  it("laesst den Filter der Vorlage auf `kind == locality` stehen", () => {
    // Jeder zusaetzliche Zahlen-/all-any-Ausdruck liefert auf dieser
    // Vektorkachel-Quelle 0 Features — die Karte waere dann leer.
    expect(filter).toEqual(["==", ["get", "kind"], "locality"]);
  });

  it("gewichtet Gemeinden ueber symbol-sort-key, kleinere Orte mit Zuschlag", () => {
    const key = JSON.stringify(layout["symbol-sort-key"]);
    expect(key).toContain("population_rank");
    expect(key).toContain("village");
    expect(key).toContain("quarter");
  });

  it("stellt POIs und Stadtteile stumm, ohne Layer zu entfernen", () => {
    for (const id of ["pois", "places_subplace"]) {
      const layer = style.layers.find((l) => l.id === id);
      expect(layer, id).toBeDefined();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((layer as any).layout?.["text-field"]).toBe("");
    }
    expect(style.layers.some((l) => l.id === "places_locality")).toBe(true);
  });
});
