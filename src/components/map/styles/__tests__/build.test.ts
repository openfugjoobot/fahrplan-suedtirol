import { describe, expect, it } from "vitest";

import { vectorStyle } from "../build";

/**
 * Regressionstests fuer die Ortsnamen.
 *
 * Der Bug war still: die Karte meldete „bereit”, zeigte aber keine Ortsnamen.
 * Acht Reparaturversuche am EINEN Vorlagen-Layer (`places_locality`) sind
 * gescheitert (siehe MIGRATION.md). Jetzt gibt es drei eigene Label-Layer mit
 * je einem Filter, der nachweislich funktioniert — diese Tests halten das fest.
 */
describe("vectorStyle — Ortsnamen", () => {
  const style = vectorStyle({ name: "standard", lang: "de" });
  const find = (id: string) =>
    style.layers.find((l) => l.id === id) as unknown as
      | { filter?: unknown; layout?: Record<string, unknown>; paint?: Record<string, unknown> }
      | undefined;

  it("ersetzt den Vorlagen-Layer durch drei eigene Label-Layer", () => {
    expect(find("places_locality")).toBeUndefined();
    for (const id of ["places_locality_label", "places_village_label", "places_hamlet_label"]) {
      expect(find(id), id).toBeDefined();
    }
  });

  it("filtert nach `kind_detail` — nur String-Vergleiche, keine Zahlen", () => {
    // Zahlenfilter (`population_rank`) liefern auf dieser Kachel-Quelle 0 Features.
    expect(find("places_locality_label")?.filter).toEqual([
      "in",
      ["get", "kind_detail"],
      ["literal", ["locality", "city"]],
    ]);
    expect(JSON.stringify(find("places_village_label")?.filter)).toContain("village");
    expect(JSON.stringify(find("places_hamlet_label")?.filter)).toContain("hamlet");
    for (const id of ["places_locality_label", "places_village_label", "places_hamlet_label"]) {
      expect(JSON.stringify(find(id)?.filter)).not.toContain("population_rank");
    }
  });

  it("zeigt Hoefe und Weiler erst ab z15", () => {
    const hamlet = style.layers.find((l) => l.id === "places_hamlet_label") as
      | { minzoom?: number }
      | undefined;
    expect(hamlet?.minzoom).toBe(15);
  });

  it("baut das text-field selbst aus `name:<lang>` mit Rueckfall auf `name`", () => {
    const field = JSON.stringify(find("places_locality_label")?.layout?.["text-field"]);
    expect(field).toContain("name:de");
    expect(field).toContain("coalesce");
    // Kein `format` in einem `case` — MapLibre verwirft solche Labels still.
    expect(field).not.toContain("format");
  });

  it("bricht Ortsnamen nicht um (kein text-max-width)", () => {
    // Mit text-max-width 7 wurde „Bolzano - Bozen” zweizeilig und belegte
    // im Kollisionswettbewerb zwei Plaetze — andere Namen fielen weg.
    for (const id of ["places_locality_label", "places_village_label"]) {
      expect(find(id)?.layout?.["text-max-width"], id).toBeUndefined();
    }
  });

  it("nimmt die Textfarbe aus der Vorlage — Palette statt Literal", () => {
    // Palette kommt aus tokens.css ueber palette.generated.ts; der Layer
    // uebernimmt, was die Vorlage fuer `places_locality` gesetzt hat.
    const color = find("places_locality_label")?.paint?.["text-color"];
    expect(typeof color).toBe("string");
    // Die Vorlage liefert die Palettenfarbe (hier #0F1C22), nicht unser
    // Fruehwert #5c5c5c — sonst waere der Platzhalter durchgerutscht.
    expect(color).not.toBe("#5c5c5c");
  });

  it("stellt POIs und Stadtteile stumm, ohne Layer zu entfernen", () => {
    for (const id of ["pois", "places_subplace"]) {
      const layer = style.layers.find((l) => l.id === id);
      expect(layer, id).toBeDefined();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((layer as any).layout?.["text-field"]).toBe("");
    }
  });
});
