import { describe, expect, it } from "vitest";
import { aimThread, snapThread, startThread, stepThread, threadPath } from "../ringThread";
import type { ThreadState } from "../ringThread";

/**
 * Der Faden ist die einzige Bewegung der Schnellwahl, die nicht aus CSS kommt.
 * Diese Tests halten fest, was man im Browser nur muehsam sieht: er laeuft auf
 * sein Ziel zu, schwingt nicht ewig, biegt sich seitlich und wird nach einem
 * Tab-Wechsel nicht zur Schleife.
 */

/** n Schritte von je 16 ms rechnen lassen. */
function laufen(s: ThreadState, schritte: number, ab = 0): ThreadState {
  let now = ab;
  for (let i = 0; i < schritte; i += 1) {
    now += 16;
    stepThread(s, now);
  }
  return s;
}

describe("startThread", () => {
  it("beginnt am Anfangspunkt und ruht", () => {
    const s = startThread(10, 20, 80, 90, 1000);
    expect(s).toMatchObject({ ax: 10, ay: 20, bx: 10, by: 20, tx: 80, ty: 90, vx: 0, vy: 0 });
    expect(s.bend).toBe(0);
    expect(s.last).toBe(1000);
  });
});

describe("stepThread", () => {
  it("zieht den Endpunkt zum Ziel", () => {
    const s = laufen(startThread(0, 0, 80, 90, 0), 120);
    expect(s.bx).toBeCloseTo(80, 0);
    expect(s.by).toBeCloseTo(90, 0);
  });

  it("schwingt aus, statt um das Ziel zu kreisen", () => {
    // Nach zwei Sekunden darf kaum noch Geschwindigkeit uebrig sein; sonst
    // zitterte der Faden im Ruhezustand sichtbar.
    const s = laufen(startThread(0, 0, 50, 50, 0), 125);
    expect(Math.hypot(s.vx, s.vy)).toBeLessThan(1);
  });

  it("biegt sich, wenn das Ziel seitlich springt", () => {
    // Gerade Verbindung, Endpunkt steht — dann springt der Finger zur Seite.
    const s = startThread(0, 0, 100, 0, 0);
    laufen(s, 60);
    aimThread(s, 100, 60);
    laufen(s, 2);
    // Das seitliche Nachhinken zieht die Mitte zur Seite; das Vorzeichen
    // folgt der Normalen, hier nach unten (Bildschirm-y).
    expect(s.bend).toBeLessThan(0);
  });

  it("begrenzt die Biegung, statt den Faden zur Schleife zu machen", () => {
    for (const seitlich of [-500, 60, 500]) {
      const s = startThread(0, 0, 100, 0, 0);
      laufen(s, 60);
      aimThread(s, 100, seitlich);
      laufen(s, 40);
      expect(Math.abs(s.bend)).toBeLessThanOrEqual(16.5);
    }
  });

  it("bleibt nach einem Tab-Wechsel ruhig", () => {
    // `dt` wird begrenzt: ein Sprung von 30 s darf die Feder nicht ausreissen.
    const s = startThread(0, 0, 10, 10, 0);
    stepThread(s, 30_000);
    expect(Math.abs(s.bx)).toBeLessThan(1000);
    expect(Math.abs(s.vx)).toBeLessThan(100_000);
  });
});

describe("aimThread / snapThread", () => {
  it("setzt beim Zielen nur das Ziel", () => {
    const s = startThread(0, 0, 10, 10, 0);
    aimThread(s, 70, 80);
    expect(s.tx).toBe(70);
    expect(s.by).toBe(0);
  });

  it("setzt beim ersten Zug den Endpunkt direkt dorthin", () => {
    // Sonst haengt der Faden beim Losziehen sichtbar hinterher (Wunsch 16.12.).
    const s = startThread(0, 0, 10, 10, 0);
    stepThread(s, 16);
    snapThread(s, 70, 80);
    expect(s).toMatchObject({ bx: 70, by: 80, vx: 0, vy: 0 });
  });
});

describe("threadPath", () => {
  it("beschreibt eine quadratische Kurve von Anfang zu Endpunkt", () => {
    const s = startThread(10, 20, 30, 40, 0);
    snapThread(s, 90, 40);
    expect(threadPath(s)).toMatch(/^M 10 20 Q [\d.-]+ [\d.-]+ 90 40$/);
  });

  it("legt die Mitte ohne Biegung genau zwischen die Enden", () => {
    const s = startThread(0, 0, 100, 0, 0);
    snapThread(s, 100, 0);
    expect(threadPath(s)).toBe("M 0 0 Q 50 0 100 0");
  });

  it("verschiebt die Mitte senkrecht zur Verbindung", () => {
    const s = startThread(0, 0, 100, 0, 0);
    snapThread(s, 100, 0);
    s.bend = 10;
    // Waagerechte Verbindung: die Biegung geht nach unten (Bildschirm-y).
    expect(threadPath(s)).toBe("M 0 0 Q 50 10 100 0");
  });
});
