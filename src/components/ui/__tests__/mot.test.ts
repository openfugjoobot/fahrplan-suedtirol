import { describe, expect, test } from "vitest";
import { motKind, motIcon, MOT_ORDER } from "../mot";

describe("motKind", () => {
  test("EFA-MOT-Liste der Haltestelle: erster Treffer zählt", () => {
    expect(motKind("0,5,6")).toBe("train");
    expect(motKind("5")).toBe("bus");
    expect(motKind("6")).toBe("cableway");
    expect(motKind("11")).toBe("walk");
  });

  test("Bereiche 40–49 Seilbahn, 50–59 Zug, 90–99 Fußweg", () => {
    expect(motKind("42")).toBe("cableway");
    expect(motKind("51")).toBe("train");
    expect(motKind("96")).toBe("walk");
  });

  test("Fallback ist Bus, nicht Zug", () => {
    expect(motKind(undefined)).toBe("bus");
    expect(motKind("")).toBe("bus");
    expect(motKind("abc")).toBe("bus");
    expect(motKind("99x")).toBe("bus");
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
