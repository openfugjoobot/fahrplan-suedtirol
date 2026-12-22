import { describe, expect, test } from "vitest";
import type { Stop } from "@/domain/stop";
import { MAX_SUGGESTIONS, flattenStops, kindLabelKey, splitMatch } from "../stopSuggestions";

const stop = (id: string, name: string, kind: Stop["kind"], quality = 0): Stop => ({
  id,
  name,
  kind,
  quality,
  place: "Bozen",
});

describe("flattenStops", () => {
  test("mischt die Arten reihum und kappt bei der Hoechstzahl", () => {
    /*
      Vorher: acht Treffer JE Art (bis 32 Zeilen). Jetzt: eine flache Liste,
      in der jede Art vorkommt — Haltestellen zuerst, dann Adressen, dann
      Orte, danach die jeweils zweiten.
    */
    const stops = [
      ...Array.from({ length: 8 }, (_, i) => stop(`s${i}`, `Halt ${i}`, "stop", 100 - i)),
      ...Array.from({ length: 8 }, (_, i) => stop(`a${i}`, `Adresse ${i}`, "address", 80 - i)),
      ...Array.from({ length: 8 }, (_, i) => stop(`p${i}`, `Ort ${i}`, "poi", 60 - i)),
    ];

    const liste = flattenStops(stops);

    expect(liste).toHaveLength(MAX_SUGGESTIONS);
    expect(liste.map((eintrag) => eintrag.id)).toEqual(["s0", "a0", "p0", "s1", "a1", "p1"]);
  });

  test("ohne Treffer bleibt die Liste leer, eine Art fuellt allein auf", () => {
    expect(flattenStops([])).toEqual([]);
    const nurHalte = Array.from({ length: 9 }, (_, i) => stop(`s${i}`, `Halt ${i}`, "stop", 9 - i));
    expect(flattenStops(nurHalte).map((eintrag) => eintrag.id)).toEqual([
      "s0",
      "s1",
      "s2",
      "s3",
      "s4",
      "s5",
    ]);
  });

  test("Straße und Adresse sind eine Art, Doppelte fallen weg", () => {
    const stops = [
      stop("streetID:67::", "Hauptplatz", "street"),
      stop("streetID:28:1", "Hauptplatz 1", "address"),
      stop("streetID:28:1", "Hauptplatz 1", "address"),
    ];
    const liste = flattenStops(stops);
    expect(liste.map((eintrag) => eintrag.id)).toEqual(["streetID:67::", "streetID:28:1"]);
  });
});

describe("splitMatch", () => {
  test("hebt den getippten Teil hervor, auch mitten im Wort", () => {
    expect(splitMatch("Bahnhof Bozen", "hof")).toEqual([
      { text: "Bahn", hit: false },
      { text: "hof", hit: true },
      { text: " Bozen", hit: false },
    ]);
  });

  test("Gross- und Kleinschreibung zaehlt nicht", () => {
    expect(splitMatch("Busbahnhof Bozen", "BUS")).toEqual([
      { text: "Bus", hit: true },
      { text: "bahnhof Bozen", hit: false },
    ]);
  });

  test("mehrere Suchwoerter werden einzeln gefunden", () => {
    expect(splitMatch("Neumarkt, Hauptplatz 1", "neumarkt hauptplatz")).toEqual([
      { text: "Neumarkt", hit: true },
      { text: ", ", hit: false },
      { text: "Hauptplatz", hit: true },
      { text: " 1", hit: false },
    ]);
  });

  test("ueberlappende Woerter ergeben keine doppelte Marke", () => {
    expect(splitMatch("Hauptplatz", "haupt platz")).toEqual([{ text: "Hauptplatz", hit: true }]);
  });

  test("ohne Fundstelle bleibt der Text unveraendert", () => {
    expect(splitMatch("Bahnhof Bozen", "Meran")).toEqual([{ text: "Bahnhof Bozen", hit: false }]);
    expect(splitMatch("Bahnhof Bozen", "   ")).toEqual([{ text: "Bahnhof Bozen", hit: false }]);
    expect(splitMatch("", "bo")).toEqual([{ text: "", hit: false }]);
  });
});

describe("kindLabelKey", () => {
  test("Strasse zaehlt als Adresse, fehlende Art als Haltestelle", () => {
    expect(kindLabelKey(stop("1", "Hauptplatz", "street"))).toBe("search.kindAddress");
    expect(kindLabelKey(stop("2", "Hauptplatz 1", "address"))).toBe("search.kindAddress");
    expect(kindLabelKey({ id: "3", name: "Bahnhof Bozen" })).toBe("search.kindStop");
    expect(kindLabelKey(stop("4", "Therme", "poi"))).toBe("search.kindPlace");
  });
});
