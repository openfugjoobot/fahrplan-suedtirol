import { describe, expect, test } from "vitest";
import { shortLine, trainPrefix } from "../lineLabel";

describe("shortLine", () => {
  test("entfernt den Produktnamen hinter der Nummer", () => {
    expect(shortLine("R 17149 Treno regionale")).toBe("R 17149");
    expect(shortLine("201")).toBe("201");
    expect(shortLine("R 4")).toBe("R 4");
  });
  /*
    Unterlinien tragen einen Punkt ("135.1", "355.3"). Der gehoert zur
    Liniennummer — vorher schnitt das Muster ihn ab und das Badge zeigte "135".
  */
  test("behaelt die Unterlinie hinter dem Punkt", () => {
    expect(shortLine("135.1")).toBe("135.1");
    expect(shortLine("420.2")).toBe("420.2");
    expect(shortLine("355.3")).toBe("355.3");
    expect(shortLine("135.1 Citybus Eppan")).toBe("135.1");
  });
  test("behaelt Buchstabenkennungen", () => {
    expect(shortLine("7A")).toBe("7A");
    expect(shortLine("B250")).toBe("B250");
  });
  test("leere Eingabe ergibt einen Gedankenstrich", () => {
    expect(shortLine("")).toBe("—");
  });
});

describe("trainPrefix", () => {
  test("nimmt das Kürzel aus dem EFA-Symbol", () => {
    expect(trainPrefix("REG", "")).toBe("R");
    expect(trainPrefix("IC", "")).toBe("IC");
    expect(trainPrefix("RJ", "")).toBe("RJ");
  });
  test("fällt auf den Produktnamen zurück", () => {
    expect(trainPrefix(undefined, "Regionalzug")).toBe("R");
    expect(trainPrefix("", "Intercity")).toBe("IC");
    expect(trainPrefix(undefined, "Bus")).toBeNull();
  });
  /*
    Vinschgaubahn (Linie 250): EFA legt die LINIENNUMMER in `symbol`. Sie darf
    nicht als Gattung vor der Zugnummer landen ("250 7038") — die Gattung
    kommt dann aus dem Produkt.
  */
  test("behandelt eine reine Zahl als Linie, nicht als Gattung", () => {
    expect(trainPrefix("250", "Regionalzug")).toBe("R");
    expect(trainPrefix("250", "")).toBeNull();
  });
});
