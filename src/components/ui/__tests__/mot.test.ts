import { describe, expect, test } from "vitest";
import { motKind, motIcon, MOT_ORDER } from "../mot";

describe("motKind — Codes statt Namen, Priorität train > cableway > bus", () => {
  test("Symbolspalte: 0/1/2/6 Zug, 3 Bus, 8/11/12 Seilbahn", () => {
    expect(motKind("0")).toBe("train");
    expect(motKind("1")).toBe("train");
    expect(motKind("2")).toBe("train");
    expect(motKind("6")).toBe("train");
    expect(motKind("3")).toBe("bus");
    expect(motKind("5")).toBe("bus");
    expect(motKind("7")).toBe("bus");
    expect(motKind("8")).toBe("cableway");
    expect(motKind("11")).toBe("cableway");
    expect(motKind("12")).toBe("cableway");
  });

  test("Bereiche: 50–59 Zug, 90–99 Fußweg", () => {
    expect(motKind("55")).toBe("train");
    expect(motKind("95")).toBe("walk");
  });

  test("mehrere Codes: Zug gewinnt über Seilbahn über Bus", () => {
    expect(motKind("0,5,6,7,17")).toBe("train");
    expect(motKind("5,7,11")).toBe("cableway");
    expect(motKind("5,7,17")).toBe("bus");
    expect(motKind("12,7")).toBe("cableway");
  });

  test("echte STA-Haltestellen", () => {
    // Bozen, Rittner Seilbahn: 8 = Seilbahn, 6 = Zug (Regionalbus-Symbol)
    expect(motKind("5,6,8,17")).toBe("train");
    expect(motKind("0,6,8,11,17")).toBe("train"); // Oberbozen (Ritten), Rittner Seilbahn
    expect(motKind("6,7,11")).toBe("train"); // Meransen: enthält 6 (Zug-Symbol) → Zug gewinnt
    expect(motKind("5,7,17")).toBe("bus"); // Bozen, Busbahnhof (nur Buscodes)
    expect(motKind("5")).toBe("bus"); // Bozen, Waltherplatz
    expect(motKind("5,6,8")).toBe("train"); // Seilbahn Kohlern
  });

  test("leer oder unlesbar → bus", () => {
    expect(motKind(undefined)).toBe("bus");
    expect(motKind("")).toBe("bus");
    expect(motKind("abc")).toBe("bus");
  });
});

describe("motIcon", () => {
  test("jede Gattung hat ein eigenes Icon", () => {
    expect(motIcon("train")).toBe("train-front");
    expect(motIcon("bus")).toBe("bus");
    expect(motIcon("cableway")).toBe("cable-car");
    expect(motIcon("walk")).toBe("footprints");
  });

  test("Reihenfolge für Filter-Chips", () => {
    expect([...MOT_ORDER]).toEqual(["bus", "train", "cableway", "walk"]);
  });
});
