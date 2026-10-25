import { describe, expect, test } from "vitest";
import { motKind, motIcon, motKindFromModeType, motKindForLeg, motKinds } from "../mot";

describe("motKind — Codes statt Namen, Zug > Seilbahn > Bus", () => {
  test("einzelne Codes", () => {
    expect(motKind("0")).toBe("train");
    expect(motKind("1")).toBe("train");
    expect(motKind("2")).toBe("train");
    expect(motKind("6")).toBe("bus");
    expect(motKind("3")).toBe("bus");
    expect(motKind("5")).toBe("bus");
    expect(motKind("7")).toBe("bus");
    expect(motKind("8")).toBe("cableway");
    expect(motKind("12")).toBe("cableway");
    expect(motKind("95")).toBe("walk");
  });

  test("Zug gewinnt gegen Seilbahn und Bus", () => {
    expect(motKind("0,5,6,7,17")).toBe("train");
    expect(motKind("0,6,8,11,17")).toBe("train");
  });

  test("ohne Zug-Code gewinnt Seilbahn vor Bus", () => {
    expect(motKind("5,6,8,17")).toBe("cableway");
    expect(motKind("5,6,8")).toBe("cableway");
    expect(motKind("6,7,11")).toBe("bus");
    expect(motKind("5,7,17")).toBe("bus");
  });

  test("echte STA-Haltestellen", () => {
    expect(motKind("6,7,11")).toBe("bus"); // Meransen, Seilbahn Meransen (nur Bus 413)
    expect(motKind("5,6,8,17")).toBe("cableway"); // Bozen, Rittner Seilbahn (Funivia 161)
    expect(motKind("0,6,8,11,17")).toBe("train"); // Oberbozen (Ritten) (Rittner Bahn)
    expect(motKind("0,5,6,7,17")).toBe("train"); // Bozen, Bahnhof Bozen
    expect(motKind("5,6,7,17")).toBe("bus"); // Bozen, Busbahnhof
    expect(motKind("5,6,8")).toBe("cableway"); // Seilbahn Kohlern
  });

  test("Ersatzbus: 17 ALLEIN ist der Ersatzbus, neben Bus-Codes bleibt es Bus", () => {
    /*
      Die Abfahrtsliste liefert den Ersatzbus als einziges motType 17 („B250
      Bus sostitutivo", Mals) — der stand dort blau statt orange. In der
      Haltestellenliste steht 17 nie allein, deshalb darf der Einzelwert die
      Regel „Zug > Seilbahn > Bus" nicht aufweichen.
    */
    expect(motKind("17")).toBe("replacement");
    // Unveraendert: 17 neben anderen Codes zaehlt als Bus.
    expect(motKind("5,7,17")).toBe("bus");
    expect(motKind("0,5,6,7,17")).toBe("train");
    expect(motKind("5,6,8,17")).toBe("cableway");
  });

  test("Ersatzbus in einer Verbindung: Liniencode schlaegt den Verkehrsmitteltyp", () => {
    // Leg von B250: code 17, mode.type 3 (Bus) -> ohne den Code waere er blau.
    expect(motKindForLeg({ code: "17", modeType: "3" })).toBe("replacement");
    // Normale Bus-Etappe bleibt Bus, Zug-Etappe bleibt Zug.
    expect(motKindForLeg({ code: "3", modeType: "3" })).toBe("bus");
    expect(motKindForLeg({ code: "0", modeType: "6" })).toBe("train");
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
});

describe("motKindFromModeType — Trip-Request", () => {
  test("modes.type: 99/100 Fußweg, 6 Zug, 3 Bus, 8/12 Seilbahn", () => {
    expect(motKindFromModeType("99")).toBe("walk");
    expect(motKindFromModeType("100")).toBe("walk");
    expect(motKindFromModeType("6")).toBe("train");
    expect(motKindFromModeType("0")).toBe("train");
    expect(motKindFromModeType("3")).toBe("bus");
    expect(motKindFromModeType("5")).toBe("bus");
    expect(motKindFromModeType("7")).toBe("bus");
    expect(motKindFromModeType("8")).toBe("cableway");
    expect(motKindFromModeType("12")).toBe("cableway");
  });

  test("unbekannt oder leer → null (Aufrufer entscheidet weiter)", () => {
    expect(motKindFromModeType(undefined)).toBeNull();
    expect(motKindFromModeType("")).toBeNull();
    expect(motKindFromModeType("abc")).toBeNull();
  });
});

describe("motKindForLeg — eine Regel für Etappen", () => {
  test("Ersatzbus-Code schlägt mode.type", () => {
    expect(motKindForLeg({ code: "17", modeType: "3" })).toBe("replacement");
  });
  test("mode.type schlägt motType", () => {
    expect(motKindForLeg({ modeType: "6", mot: "5" })).toBe("train");
  });
  test("fällt auf motType zurück", () => {
    expect(motKindForLeg({ mot: "0" })).toBe("train");
  });
});

describe("motKinds — alle Gattungen einer Haltestelle", () => {
  test("liefert jede Gattung, nicht nur die stärkste", () => {
    // 3 = Stadtbus, 12 = Seilbahn, 55 = Zug
    expect(motKinds("3,12,55")).toEqual(["train", "cableway", "bus"]);
    expect(motKinds("5,6,7")).toEqual(["bus"]);
    expect(motKinds("5,6,8")).toEqual(["cableway", "bus"]);
  });
  test("Regionalbus 6 zählt nie als Zug", () => {
    expect(motKinds("6")).toEqual(["bus"]);
  });
  test("ohne erkannten Code leer", () => {
    expect(motKinds(undefined)).toEqual([]);
    expect(motKinds("")).toEqual([]);
    expect(motKinds("11")).toEqual([]);
  });
});
