import { describe, expect, test } from "vitest";
import { motKind, motIcon, MOT_ORDER } from "../mot";

describe("motKind — Codes statt Namen, Seilbahn > Zug > Bus", () => {
  test("einzelne Codes", () => {
    expect(motKind("8")).toBe("cableway");
    expect(motKind("11")).toBe("cableway");
    expect(motKind("12")).toBe("cableway");
    expect(motKind("0")).toBe("train");
    expect(motKind("1")).toBe("train");
    expect(motKind("2")).toBe("train");
    expect(motKind("6")).toBe("train");
    expect(motKind("3")).toBe("bus");
    expect(motKind("5")).toBe("bus");
    expect(motKind("7")).toBe("bus");
    expect(motKind("95")).toBe("walk");
  });

  test("Seilbahn-Code gewinnt gegen Zug und Bus", () => {
    expect(motKind("5,6,8,17")).toBe("cableway");
    expect(motKind("5,6,8")).toBe("cableway");
    expect(motKind("0,6,8,11,17")).toBe("cableway");
    expect(motKind("6,7,12")).toBe("cableway");
  });

  test("ohne Seilbahn-Code gewinnt Zug vor Bus", () => {
    expect(motKind("6,7,11")).toBe("cableway"); // 11 ist selbst Seilbahn-Code
    expect(motKind("0,5,6,7,17")).toBe("train");
    expect(motKind("5,6,7,17")).toBe("train");
    expect(motKind("6,7")).toBe("train");
  });

  test("echte STA-Haltestellen", () => {
    expect(motKind("5,6,8,17")).toBe("cableway"); // Bozen, Rittner Seilbahn (weil 8)
    expect(motKind("6,7,17")).toBe("train"); // Meransen ohne Seilbahn-Code
    expect(motKind("5,7,17")).toBe("bus"); // Bozen, Busbahnhof
    expect(motKind("5,6,8")).toBe("cableway"); // Seilbahn Kohlern (weil 8)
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
