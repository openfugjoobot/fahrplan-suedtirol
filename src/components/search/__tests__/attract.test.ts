import { describe, expect, it } from "vitest";
import { attractFrame } from "../attract";

/*
  Die Andeutung auf der Landing Page zieht den Faden vom ersten zum zweiten
  Halt. Das Ziel muss dabei blau sein, SOLANGE der Faden darauf zuläuft —
  vorher leuchtete es nur in dem kurzen Stück, in dem der Faden schon am Ziel
  hing (gemeldet 25.12.).
*/
const A = { x: 50, y: 20 };
const B = { x: 75, y: 40 };
const ZIEL = "66002084";

describe("attractFrame", () => {
  it("markiert das Ziel von Anfang an und bis zum Rückweg", () => {
    for (const t of [0, 0.1, 0.3, 0.44, 0.5, 0.6, 0.67]) {
      expect(attractFrame(t, A, B, ZIEL).targetId, `t=${t}`).toBe(ZIEL);
    }
  });

  it("nimmt die Markierung zurück, sobald der Faden zurückzieht", () => {
    for (const t of [0.68, 0.75, 0.9, 1]) {
      expect(attractFrame(t, A, B, ZIEL).targetId, `t=${t}`).toBeNull();
    }
  });

  it("lässt den Faden weiter dem Punkt folgen", () => {
    // Auf halbem Weg liegt der Punkt auf der Verbindung, nicht schon am Ziel.
    const frueh = attractFrame(0.2, A, B, ZIEL).punkt;
    expect(frueh.x).toBeGreaterThan(A.x);
    expect(frueh.x).toBeLessThan(B.x);
    expect(frueh.y).toBeGreaterThan(A.y);
    expect(frueh.y).toBeLessThan(B.y);

    // Am Ziel (0,45–0,68) steht der Punkt exakt auf B.
    expect(attractFrame(0.5, A, B, ZIEL).punkt).toEqual(B);

    // Rückweg: wieder zwischen B und A, aber hinter B.
    const spaet = attractFrame(0.8, A, B, ZIEL).punkt;
    expect(spaet.x).toBeLessThan(B.x);
    expect(spaet.x).toBeGreaterThan(A.x);
  });

  it("endet nach dem Rückweg am Start", () => {
    expect(attractFrame(1, A, B, ZIEL)).toEqual({ punkt: A, targetId: null });
  });
});
