import { describe, expect, test } from "vitest";
import { getMessages } from "@/i18n/messages";
import { groupStops } from "../groupStops";
import type { Stop } from "@/domain/stop";

const stop = (id: string, kind: Stop["kind"], quality: number, name = `Halt ${id}`): Stop => ({
  id,
  name,
  place: "Bozen",
  kind,
  quality,
});

describe("groupStops", () => {
  test("Haltestellen zuerst, danach Adressen, POIs", () => {
    const groups = groupStops([
      stop("s1", "street", 900),
      stop("a1", "address", 901),
      stop("h1", "stop", 500),
      stop("p1", "poi", 950),
    ]);
    // Straßen gehören zu den Adressen — keine eigene „Straßen"-Gruppe mehr.
    expect(groups.map((group) => group.kind)).toEqual(["stop", "address", "poi"]);
    expect(groups[1].items.map((item) => item.id)).toEqual(["a1", "s1"]);
  });

  test("innerhalb einer Gruppe nach quality absteigend", () => {
    const groups = groupStops([stop("a", "stop", 500), stop("b", "stop", 900), stop("c", "stop", 700)]);
    expect(groups[0].items.map((item) => item.id)).toEqual(["b", "c", "a"]);
  });

  test("leere Gruppen fallen weg, fehlende Art zählt als Haltestelle", () => {
    const groups = groupStops([{ id: "x", name: "Ohne Art", quality: 10 }]);
    expect(groups).toHaveLength(1);
    expect(groups[0].kind).toBe("stop");
  });

  test("Gruppen tragen ein Label für die Liste", () => {
    /*
      Die Gruppen liefern KATALOG-SCHLUESSEL, nicht fertige Texte: die Sprache
      kennt nur die Ansicht. Hier wird deshalb gegen den deutschen Katalog
      aufgeloest — so bleibt die Aussage „die Gruppe hat eine Beschriftung".
    */
    const de = getMessages("de");
    const groups = groupStops([stop("h", "stop", 1), stop("a", "address", 1)]);
    expect(groups.map((group) => de[group.label])).toEqual(["Haltestellen", "Adressen"]);
  });

  test("stabile Reihenfolge bei gleicher quality", () => {
    const groups = groupStops([stop("first", "stop", 100), stop("second", "stop", 100)]);
    expect(groups[0].items.map((item) => item.id)).toEqual(["first", "second"]);
  });

  test("doppelte Halte aus EFA werden entfernt (React-Key-Warnung)", () => {
    /*
      Gemessen 07.12.: EFA lieferte `66000301` zweimal in derselben Gruppe.
      React warnte „Encountered two children with the same key", und in der
      Vorschlagsliste konnte eine Zeile fehlen. Gleiche id = gleicher Halt.
    */
    const groups = groupStops([
      stop("66000301", "stop", 900, "Meran, Bahnhof Meran Untermais"),
      stop("66000301", "stop", 900, "Bahnhof Meran Untermais"),
      stop("66000210", "stop", 950, "Meran, Bahnhof Meran"),
    ]);
    expect(groups[0].items.map((item) => item.id)).toEqual(["66000210", "66000301"]);
    expect(groups[0].items[1].name).toBe("Meran, Bahnhof Meran Untermais");
  });
});
