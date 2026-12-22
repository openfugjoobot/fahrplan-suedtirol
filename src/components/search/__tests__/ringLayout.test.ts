import { describe, expect, it } from "vitest";
import { STAGE_HEIGHT_CSS, ringLayout, type RingLayoutInput } from "../ringLayout";

/**
 * Die Ringgeometrie war der Teil von `RingSearch`, der sich nur im Browser
 * pruefen liess. Diese Tests halten die Eigenschaften fest, die man mit dem
 * Auge nicht zuverlaessig sieht: gleichmaessige Plaetze, Kreisform, mittige
 * Zeile, kein Ueberlappen bei grosser Schrift.
 *
 * Zwei Koordinatensysteme, wie im Modul beschrieben: `ringSquare` rechnet im
 * Quadrat (dort ist der Ring ein echter Kreis), `nodePoint`/`toStage` legen das
 * Ergebnis auf die oben und unten zugeschnittene Buehne — dabei wird nur die
 * Hoehe gestaucht, die Breite bleibt.
 */

const base: RingLayoutInput = {
  stops: 3,
  canAdd: true,
  compact: false,
  stageSize: 380,
  remPx: 16,
  ringLabelHeightPx: 0,
  rowLabelHeightPx: 0,
};

const layout = (over: Partial<RingLayoutInput> = {}) => ringLayout({ ...base, ...over });

/** Abstand zweier Punkte — in Prozent der Buehne. */
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("ringLayout: Ring", () => {
  it("setzt die Halte auf einen Kreis um die Mitte", () => {
    const l = layout({ stops: 4 });
    const radius = dist(l.ringSquare(null), l.ringSquare(0));
    for (let index = 1; index < 4; index += 1) {
      // Gleicher Abstand zur Mitte: die Plaetze liegen auf einem Kreis.
      expect(dist(l.ringSquare(null), l.ringSquare(index))).toBeCloseTo(radius, 6);
    }
  });

  it("verteilt die Plaetze gleichmaessig und faengt oben an", () => {
    // 2 Halte + Lupe + Plus = 4 Plaetze: oben, rechts, unten, links.
    const l = layout({ stops: 2, canAdd: true });
    const oben = l.ringSquare(0);
    const rechts = l.ringSquare(1);
    expect(oben.y).toBeLessThan(l.ringSquare(null).y);
    expect(rechts.x).toBeGreaterThan(l.ringSquare(null).x);
    expect(dist(l.ringSquare(null), rechts)).toBeCloseTo(dist(l.ringSquare(null), oben), 6);
  });

  it("haelt die Lupe von den Halten weg", () => {
    const l = layout({ stops: 2, canAdd: true });
    const punkte = [l.ringSquare(0), l.ringSquare(1), l.searchPoint, l.addPoint];
    for (let a = 0; a < punkte.length; a += 1) {
      for (let b = a + 1; b < punkte.length; b += 1) {
        expect(dist(punkte[a], punkte[b])).toBeGreaterThan(1);
      }
    }
  });

  it("schneidet die Buehne auf den tiefsten Kreis samt Beschriftung zu", () => {
    const l = layout({ stops: 5 });
    // Zielhoehe ist die aufgeklappte Suchmaske (16,319 rem); oben darf nichts
    // ueberstehen und unten nichts abgeschnitten werden.
    expect(l.ringHeight).toBeGreaterThanOrEqual(16.319 * base.remPx);
    const tiefster = Math.max(...Array.from({ length: 5 }, (_, i) => l.nodePoint(i).y));
    expect(tiefster).toBeLessThan(100);
    expect(l.nodePoint(0).y).toBeGreaterThan(0);
  });

  it("bleibt vor der ersten Messung bei einem ruhigen Ersatzradius", () => {
    const l = layout({ stageSize: 0 });
    expect(l.ringHeight).toBe(0);
    // Ohne Messung wird nicht zugeschnitten: die Punkte bleiben im Quadrat.
    expect(l.toStage(l.ringSquare(0))).toEqual(l.ringSquare(0));
  });

  it("schrumpft nicht unter 18 und waechst nicht ueber 40 Prozent Radius", () => {
    for (const stageSize of [120, 380, 2000]) {
      const l = layout({ stageSize, stops: 5 });
      const radius = dist(l.ringSquare(null), l.ringSquare(1));
      expect(radius).toBeGreaterThanOrEqual(18 - 0.0001);
      expect(radius).toBeLessThanOrEqual(40 + 0.0001);
    }
  });
});

describe("ringLayout: Zeile", () => {
  it("legt alle Plaetze auf dieselbe Hoehe", () => {
    const l = layout({ compact: true, stops: 2 });
    expect(l.nodePoint(0).y).toBe(l.nodePoint(1).y);
    expect(l.searchPoint.y).toBe(l.nodePoint(0).y);
    expect(l.addPoint.y).toBe(l.nodePoint(0).y);
  });

  it("verkleinert die Kreise erst ab sechs Plaetzen", () => {
    // 5 Halte + Mitte + Lupe + Plus = 8 Plaetze.
    expect(layout({ compact: true, stops: 5 }).rowSmall).toBe(true);
    // 1 Halt + Mitte + Lupe + Plus = 4 Plaetze bleiben gross (Wunsch 18.12.).
    expect(layout({ compact: true, stops: 1 }).rowSmall).toBe(false);
  });

  it("laesst die Namen nicht ueberlappen", () => {
    const l = layout({ compact: true, stops: 5 });
    const abstand = Math.abs(l.nodePoint(1).x - l.nodePoint(0).x);
    const breiteInProzent = ((l.laneWidth ?? 0) / base.stageSize) * 100;
    expect(abstand).toBeGreaterThanOrEqual(breiteInProzent - 0.0001);
  });

  it("bleibt innerhalb der Buehne", () => {
    const l = layout({ compact: true, stops: 5 });
    for (const punkt of [l.nodePoint(0), l.nodePoint(4), l.searchPoint, l.addPoint]) {
      expect(punkt.x).toBeGreaterThan(0);
      expect(punkt.x).toBeLessThan(100);
    }
  });
});

describe("ringLayout: wenige Kreise", () => {
  it("legt Mitte und Lupe nebeneinander statt untereinander", () => {
    // Nur der Standort und die Lupe: zwei Plaetze, eine senkrechte Reihe waere
    // hier sinnlos.
    const l = layout({ stops: 0, canAdd: false });
    expect(l.horizontal).toBe(true);
    expect(l.searchPoint.y).toBe(l.horizontalY);
    expect(l.searchPoint.x).not.toBe(l.herePoint.x);
  });

  it("braucht mit einem Halt und dem Plus wieder den Ring", () => {
    // 1 Halt + Lupe + Plus = 3 Plaetze.
    expect(layout({ stops: 1, canAdd: true }).horizontal).toBe(false);
    // Ohne Plus bleiben es zwei Plaetze.
    expect(layout({ stops: 1, canAdd: false }).horizontal).toBe(true);
  });
});

describe("STAGE_HEIGHT_CSS", () => {
  it("gibt die Fallback-Hoehen in rem, nicht in px", () => {
    // In rem, damit die Buehne mit der eingestellten Schriftgroesse waechst.
    expect(STAGE_HEIGHT_CSS.row).toMatch(/^[\d.]+rem$/);
    expect(STAGE_HEIGHT_CSS.horizontal).toMatch(/^[\d.]+rem$/);
    expect(STAGE_HEIGHT_CSS.ring).toMatch(/^[\d.]+rem$/);
  });
});
