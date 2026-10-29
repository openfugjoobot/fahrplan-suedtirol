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
      ["literal", ["city", "town", "village", "locality"]],
    ]);
    // Stadtviertel liegen unter `kind: neighbourhood` mit kind_detail
    // suburb/quarter/neighbourhood/macrohood — früher lagen sie hier falsch.
    expect(JSON.stringify(find("places_village_label")?.filter)).toContain("suburb");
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
    expect(field).toContain("get");
    // Kein `format` in einem `case` — MapLibre verwirft solche Labels still.
    expect(field).not.toContain("format");
  });

  it("zeichnet Rang-Layer ohne `case` im text-field — MapLibre laesst sie sonst aus", () => {    /*
      Gemessen 05:3x/05:5x: ein `case` im `text-field` eines Symbol-Layers
      fuehrt dazu, dass MapLibre die Features dieses Layers nach einem
      Kachelwechsel gar nicht zeichnet — `querySourceFeatures` fand 6
      passende (Bozen, Leifers …), `queryRenderedFeatures` 0. Mit `coalesce`
      ist die Stadt sofort wieder im Bild. Der Test haelt das fest, damit
      niemand die „huebsche“ Doppelnamen-Variante zurueckbaut.
    */
    for (const id of [
      "places_city_label",
      "places_locality_label_rank",
      "places_district_label",
    ]) {
      const field = JSON.stringify(find(id)?.layout?.["text-field"]);
      expect(field, id).toContain("coalesce");
      expect(field, id).not.toContain('"case"');
    }
  });

  it("gibt jedem Rang-Layer genau eine kind_detail-Gruppe (Bug z11-13)", () => {
    /*
      Gemessen 05:2x: mit `city`/`town` im selben Layer wie `locality`
      (und dem Viertel-Layer davor) verlor Bozen im dichten Innenstadt-
      bereich jeden Kollisionswettbewerb — `queryRenderedFeatures` fand den
      Namen bei z12/13 nicht, obwohl die Quelle ihn hatte. Leifers (`town`)
      ebenso. Seit dem Split hat jeder Layer EINEN Filter mit EINER Gruppe,
      und `all`-Filter sind ausdruecklich verboten: `["all", ["get", …],
      ["in", …]]` liefert auf dieser Quelle 0 Features.
    */
    const filterOf = (id: string) => JSON.stringify(find(id)?.filter);
    expect(filterOf("places_city_label")).toBe(
      JSON.stringify(["in", ["get", "kind_detail"], ["literal", ["city", "town"]]]),
    );
    expect(filterOf("places_locality_label_rank")).toBe(
      JSON.stringify(["in", ["get", "kind_detail"], ["literal", ["locality"]]]),
    );
    for (const id of ["places_city_label", "places_locality_label_rank", "places_district_label", "places_hamlet_label_rank"]) {
      expect(filterOf(id), id).not.toContain('"all"');
      expect(filterOf(id), id).not.toContain("city\\\",\\\"town\\\",\\\"village");
    }
  });

  it("stellt die Stadt ans Ende der Rang-Layer (Kollision nur innerhalb eines Layers)", () => {
    /*
      Gemessen 06:1x-06:3x auf der Vorschau (Bozen, z12/13): MapLibre loest
      Kollisionen nur INNERHALB eines Layers. Stand `places_city_label` vor
      den Weiler-/Viertel-Layern, setzten die zuerst und Bozen fiel weg
      (sichtbar: „Drei Bankelen“, „Rondell“). Live umgehaengt mit moveLayer
      und wieder zurueck: [] -> Bozen -> [] bei identischer Lage.
    */
    const order = style.layers.map((l) => l.id);
    const at = (id: string) => {
      const i = order.indexOf(id);
      expect(i, id).toBeGreaterThan(-1);
      return i;
    };
    expect(at("places_city_label")).toBeGreaterThan(at("places_hamlet_label_rank"));
    expect(at("places_city_label")).toBeGreaterThan(at("places_district_label"));
    expect(at("places_city_label")).toBeGreaterThan(at("places_locality_label_rank"));
  });

  it("legt die gezeichneten Rang-Layer an und laesst sie sichtbar", () => {
    for (const id of ["places_city_label", "places_locality_label_rank", "places_district_label"]) {
      const layer = find(id);
      expect(layer, id).toBeDefined();
      expect(JSON.stringify(layer?.filter), id).toContain("kind_detail");
    }
    // Die Alt-Layer bleiben im Style, aber unsichtbar — sonst doppelte Labels.
    expect(find("places_locality_label")?.layout).toMatchObject({ visibility: "none" });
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
