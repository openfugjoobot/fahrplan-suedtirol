import { describe, expect, it, vi } from "vitest";

/**
 * Path2D fehlt in jsdom; hier zählt nur, wie viele Pfade entstehen.
 * Deshalb vor dem Import ein zählender Stub.
 */
class FakePath2D {
  static count = 0;
  constructor() {
    FakePath2D.count += 1;
  }
  arc() {}
  rect() {}
  roundRect() {}
  moveTo() {}
  lineTo() {}
}
vi.stubGlobal("Path2D", FakePath2D);

const { iconPaths, LUCIDE_IDS } = await import("../vehicleIcons");
const { LUCIDE_ICONS } = await import("@/components/ui/lucide");

/**
 * Das Fahrzeug-Symbol entsteht aus dem Lucide-Markup. Bus und Zug enthalten
 * `<rect>` (Karosserie) und Radkreise — fehlt davon etwas, sieht man nur lose
 * Striche (im Review aufgefallen, 11.11.).
 */
describe("iconPaths", () => {
  it("malt Pfade, Rechtecke und Kreise", () => {
    FakePath2D.count = 0;
    const paths = iconPaths(LUCIDE_ICONS["bus-front"]);
    // Bus: 8 Pfade + 1 Rechteck.
    expect(paths.length).toBe(9);
    expect(FakePath2D.count).toBe(9);
  });

  it("kennt das Rechteck der Bus-Karosserie", () => {
    // `bus-front` zeichnet die Karosserie als <rect>; `train-front` kommt in
    // diesem Lucide-Stand rein aus Pfaden.
    expect(LUCIDE_IDS["bus-front"]).toContain("rect:1");
    expect(LUCIDE_IDS["train-front"].every((id) => id === "path:1")).toBe(true);
  });
});
