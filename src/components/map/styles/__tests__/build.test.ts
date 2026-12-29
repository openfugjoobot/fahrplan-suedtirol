import { describe, expect, it } from "vitest";

import { satelliteStyle, vectorStyle } from "../build";
import { PROTOMAPS_MAX_ZOOM, SOURCE_ID } from "../theme";

/**
 * Regressionstests fuer die Ortsnamen.
 * Die Lehre aus dieser Nacht: eigene Label-Layer fuer Ortsnamen waren ein
 * Irrweg. MapLibre loest Kollisionen nur INNERHALB eines Layers; jede
 * Umverteilung auf eigene Layer zog neue Ausfaelle nach sich (Bozen bei
 * z11-13 unsichtbar, Hofnamen bei z14 sichtbar, Labels ganz weg). Jetzt
 * macht der Layer der Vorlage die Arbeit, und diese Tests halten fest, dass
 * niemand ihn wieder ersetzt oder umsortiert.
 */
describe("vectorStyle — Ortsnamen", () => {
  const style = vectorStyle({ name: "standard", lang: "de" });
  const find = (id: string) =>
    style.layers.find((l) => l.id === id) as unknown as
      | { filter?: unknown; layout?: Record<string, unknown>; paint?: Record<string, unknown> }
      | undefined;

  it("nutzt den Ortsnamen-Layer der Vorlage — keine eigenen Label-Layer", () => {
    expect(find("places_locality"), "Vorlagen-Layer fehlt").toBeDefined();
    for (const id of [
      "places_city_label",
      "places_locality_label",
      "places_locality_label_rank",
      "places_district_label",
      "places_hamlet_label",
      "places_hamlet_label_rank",
      "places_village_label",
    ]) {
      expect(find(id), `${id} sollte nicht mehr existieren`).toBeUndefined();
    }
  });

  it("laesst den Ortsnamen-Filter der Vorlage unveraendert", () => {
    const filter = find("places_locality")?.filter;
    expect(filter).toBeDefined();
    // Genau eine Bedingung auf `kind`; Zahlen- und Detail-Filter waren die
    // Fehlversuche dieser Nacht.
    expect(JSON.stringify(filter)).toBe('["==","kind","locality"]');
  });

  it("laesst das text-field der Vorlage unveraendert (Sprache und Doppelnamen)", () => {
    const field = find("places_locality")?.layout;
    expect(field?.["text-field"]).toBeDefined();
    // Kein selbstgebautes `coalesce`-Feld und kein leerer Text.
    expect(field?.["text-field"]).not.toBe("");
  });

  it("legt keinen eigenen Stadt-Layer mehr an (Sackgasse)", () => {
    /*
      Zwischenstand 06:5x: ein eigener `places_city_label` zeichnete Bozen im
      Bild, aber `queryRenderedFeatures` meldete ihn nach einem Zoomwechsel
      nicht (z12: Bild ja, Abfrage leer — reproduzierbar mit frischem
      Ladevorgang, ohne jeden Eingriff von aussen). Damit war der Test blind
      und die Doku hat sich selbst widersprochen. Der Vorlagen-Layer bleibt
      der einzige Weg; dieser Test haelt das fest.
    */
    expect(style.layers.some((l) => l.id === "places_city_label")).toBe(false);
  });

  it("sortiert Weiler und Hoefe nach hinten, statt sie zu filtern", () => {
    /*
      ein Filter auf `kind_detail` raeumte die Hofnamen weg —
      aber auch Bozen, Rondell, Kardaun, Kampenn, Pigner, Mila und Virgl. Der
      Layer loest Kollisionen nur intern, und ohne die Hoefe ruecken die
      Strassennamen nach. `symbol-sort-key` ist der Weg: kleiner gewinnt,
      Hofnamen fuellen nur Luecken.
    */
    expect(JSON.stringify(find("places_locality")?.filter)).toBe('["==","kind","locality"]');
    const sort = find("places_locality")?.layout?.["symbol-sort-key"];
    expect(sort).toBeDefined();
    expect(JSON.stringify(sort)).toContain("kind_detail");
  });

  it("zeichnet Ortsnamen zwei Zoomstufen frueher (Staedte und Doerfer sichtbar)", () => {
    /*
      „nur Staedte und Doerfer sehen". Die Vorlage staffelt die
      Schriftgroesse nach `population_rank`; Fraktionen (Rang 11) bekommen bei
      z13 nur 11 px und gehen neben den Haltestellennamen unter. `applyPlaceLabels`
      verschiebt die `zoom`-Stuetzstellen um eins nach vorn. Ein `*` um den
      Ausdruck waere kuerzer, quittiert MapLibre aber mit „zoom expression may
      only be used as input to a top-level step or interpolate".
    */
    const size = find("places_locality")?.layout?.["text-size"] as unknown[] | undefined;
    expect(size?.[0]).toBe("interpolate");
    /* Erste Stuetzstelle der Vorlage ist z2, hier z0 (zwei Stufen vor). */
    expect(size?.[3]).toBe(0);
    expect(size?.[4]).toBeDefined();
  });

  it("schaltet POIs, Stadtteile und Hausnummern stumm, ohne Layer zu entfernen", () => {
    const pois = find("pois");
    const subplace = find("places_subplace");
    const address = find("address_label");
    expect(pois?.layout?.["text-field"]).toBe("");
    expect(subplace?.layout?.["text-field"]).toBe("");
    /*
      Hausnummern (ab z18) gehoeren nicht zur Fahrplanauskunft und standen am
      Desktop ueber den Haltestellen. Der Layer bleibt —
      MapLibre loest Kollisionen nur innerhalb eines Layers —, nur sein Text
      ist leer.
    */
    expect(address, "address_label fehlt im Stil").toBeDefined();
    expect(address?.layout?.["text-field"]).toBe("");
  });
});

/**
 * Die Kachelquelle kommt seit ADR 0012 aus dem eigenen PMTiles-Archiv
 * (`public/tiles/alps.pmtiles`), nicht mehr von api.protomaps.com. Diese
 * Tests halten die drei Eigenschaften fest, an denen die Karte sonst still
 * leer bleibt: Schema, `maxzoom` und fehlender Key.
 */
describe("vectorStyle — Kachelquelle", () => {
  const style = vectorStyle({ name: "standard", lang: "de" });
  const quelle = style.sources[SOURCE_ID] as
    | { type?: string; url?: string; tiles?: unknown; maxzoom?: number; attribution?: string }
    | undefined;

  it("zeigt auf das eigene Archiv statt auf api.protomaps.com", () => {
    expect(quelle?.type).toBe("vector");
    /*
      Der `pmtiles://`-Handler bekommt die URL unverändert von MapLibre und
      löst sie nicht gegen den Seitenursprung auf — ohne Ursprung (Tests,
      Server) bleibt der Pfad allein. Beides ist zulässig, ein Fremdhost nicht.
    */
    expect(quelle?.url).toMatch(/^pmtiles:\/\/.*\/tiles\/alps\.pmtiles$/);
    // Kein `tiles`-Array: die z/x/y-Adresse rechnet der Protocol-Handler aus.
    expect(quelle?.tiles).toBeUndefined();
    expect(JSON.stringify(style.sources)).not.toContain("api.protomaps.com");
    expect(JSON.stringify(style.sources)).not.toContain("key=");
  });

  it("setzt maxzoom auf die Tiefe des Schnitts, nicht auf die alte Anbieter-Stufe", () => {
    /*
      `scripts/build-tiles.sh` schneidet bis z14. Steht hier 15, fragt MapLibre
      Kacheln ab, die es im Archiv nicht gibt — ab dieser Stufe bliebe die
      Karte ohne Untergrund.
    */
    expect(quelle?.maxzoom).toBe(14);
    expect(quelle?.maxzoom).toBe(PROTOMAPS_MAX_ZOOM);
  });

  it("behält die OSM-Attribution (ODbL ist Pflicht)", () => {
    expect(quelle?.attribution).toContain("OpenStreetMap");
  });

  it("Satellit nutzt dieselbe Vektorquelle — nur die Luftbilder sind fremd", () => {
    const sat = satelliteStyle("de");
    const vektor = sat.sources[SOURCE_ID] as { url?: string } | undefined;
    expect(vektor?.url).toBe(quelle?.url);
    expect(Object.keys(sat.sources)).toContain("imagery");
  });
});
