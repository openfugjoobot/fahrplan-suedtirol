import { describe, expect, it } from "vitest";
import { forServer } from "../useCompanion";
import type { CompanionState } from "@/domain/companion";

/*
  „Die Position bleibt im Gerät" ist eine Zusage an die Nutzer (ADR 0007).
  Sie hing an einer Ausschlussliste: `{ ...state, lastFromDistanceM: null, … }`.
  Ein neues, aus der Ortung abgeleitetes Feld wäre still mitgegangen.

  Deshalb hier zwei Prüfungen: die ortungsabhängigen Werte sind leer, und die
  Menge der Felder ist genau die, die der Server kennen darf.
*/

const zustand: CompanionState = {
  planId: "p1",
  phase: "riding",
  legIndex: 1,
  progressIndex: 4,
  lastFromDistanceM: 120,
  lastToDistanceM: 45,
  atToSince: 1_700_000_000_000,
  missedAt: 1_700_000_100_000,
  lastDelayMin: 3,
  lastArrivalMin: 610,
  sent: { "p1:0:boarded:auto": 1_700_000_000_000 },
  updatedAt: 1_700_000_200_000,
  revision: 7,
};

describe("forServer", () => {
  it("schickt keine aus der Ortung abgeleiteten Werte", () => {
    const fuerServer = forServer(zustand);

    expect(fuerServer.lastFromDistanceM).toBeNull();
    expect(fuerServer.lastToDistanceM).toBeNull();
    expect(fuerServer.atToSince).toBeNull();
    expect(fuerServer.missedAt).toBeNull();
  });

  it("behaelt alles, was der Server zur Auswertung braucht", () => {
    const fuerServer = forServer(zustand);

    expect(fuerServer.planId).toBe("p1");
    expect(fuerServer.phase).toBe("riding");
    expect(fuerServer.legIndex).toBe(1);
    expect(fuerServer.progressIndex).toBe(4);
    expect(fuerServer.lastDelayMin).toBe(3);
    expect(fuerServer.lastArrivalMin).toBe(610);
    expect(fuerServer.sent).toEqual(zustand.sent);
    expect(fuerServer.revision).toBe(7);
  });

  it("hat genau diese Felder — ein neues Feld muss hier entschieden werden", () => {
    expect(Object.keys(forServer(zustand)).sort()).toEqual(
      [
        "atToSince",
        "lastArrivalMin",
        "lastDelayMin",
        "lastFromDistanceM",
        "lastToDistanceM",
        "legIndex",
        "missedAt",
        "phase",
        "planId",
        "progressIndex",
        "revision",
        "sent",
        "updatedAt",
      ].sort(),
    );
  });
});
