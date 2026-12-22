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
  test("sortiert die ganze Liste nach quality absteigend, nicht nach Art", () => {
    /*
      Vorher wurden die Arten reihum gemischt: der beste Halt stand vor einer
      Adresse mit hoeherer EFA-quality. Jetzt entscheidet `quality` allein —
      gemessen am Mitschnitt vom 22.12. (Halte 439–480, Adressen 423–588,
      Strassen 379–426).
    */
    const stops = [
      stop("halt", "Halt", "stop", 480),
      stop("adresse", "Adresse", "address", 588),
      stop("strasse", "Strasse", "street", 426),
      stop("ort", "Ort", "poi", 534),
    ];

    expect(flattenStops(stops).map((eintrag) => eintrag.id)).toEqual([
      "adresse",
      "ort",
      "halt",
      "strasse",
    ]);
  });

  test("kappt bei der Hoechstzahl und behaelt die Reihenfolge des Servers bei Gleichstand", () => {
    const gleich = [
      stop("erst", "Halt erst", "stop", 500),
      stop("zweit", "Halt zweit", "stop", 500),
    ];
    expect(flattenStops(gleich).map((eintrag) => eintrag.id)).toEqual(["erst", "zweit"]);

    const viele = [
      ...Array.from({ length: 8 }, (_, i) => stop(`s${i}`, `Halt ${i}`, "stop", 100 - i)),
      ...Array.from({ length: 8 }, (_, i) => stop(`a${i}`, `Adresse ${i}`, "address", 80 - i)),
    ];
    const liste = flattenStops(viele);
    expect(liste).toHaveLength(MAX_SUGGESTIONS);
    expect(liste.map((eintrag) => eintrag.id)).toEqual(["s0", "s1", "s2", "s3", "s4", "s5"]);
  });

  test("fehlende quality landet hinten, leere Liste bleibt leer", () => {
    expect(flattenStops([])).toEqual([]);
    const stops = [
      stop("ohne", "Ohne Wert", "stop", 0),
      { id: "ohne2", name: "Ohne Feld", kind: "stop" as const },
      stop("mit", "Mit Wert", "stop", 10),
    ];
    // `stop("ohne", …)` traegt explizit 0, `ohne2` gar keinen Wert — beide hinter 10.
    expect(flattenStops(stops).map((eintrag) => eintrag.id)).toEqual(["mit", "ohne", "ohne2"]);
  });

  test("Doppelte Treffer fallen weg", () => {
    const stops = [
      stop("streetID:67::", "Hauptplatz", "street", 500),
      stop("streetID:28:1", "Hauptplatz 1", "address", 600),
      stop("streetID:28:1", "Hauptplatz 1", "address", 600),
    ];
    const liste = flattenStops(stops);
    expect(liste.map((eintrag) => eintrag.id)).toEqual(["streetID:28:1", "streetID:67::"]);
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
