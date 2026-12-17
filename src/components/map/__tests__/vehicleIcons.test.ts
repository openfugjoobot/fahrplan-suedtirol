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
 * Das Fahrzeug-Symbol entsteht aus dem Lucide-Markup. Der Bus besteht aus
 * Pfaden und zwei Radkreisen, der Zug rein aus Pfaden — fehlt davon etwas,
 * sieht man nur lose Striche (im Review aufgefallen, 11.11.).
 */
describe("iconPaths", () => {
  it("uebersetzt das Bus-Markup in Zeichenpfade, ohne etwas zu verlieren", () => {
    FakePath2D.count = 0;
    const paths = iconPaths(LUCIDE_ICONS.bus);
    // Karosserie, Fenster und die zwei Raeder — jede Zeichenoperation ist ein
    // Pfad-Objekt. Keine feste Anzahl: die kommt aus dem Lucide-Markup.
    expect(paths.length).toBeGreaterThan(1);
    expect(paths.length).toBe(FakePath2D.count);
  });

  it("nimmt dasselbe Bus-Symbol wie `motIcon` in der Liste", () => {
    // Busse: `bus` (Karosserie als Pfad, zwei Raeder als Kreise). Fruehere
    // Fassung malte `bus-front` — ein anderer Bus als in Liste und
    // Einstellungen (gemeldet 12.11.).
    expect(LUCIDE_IDS.bus.filter((id) => id === "circle:1")).toHaveLength(2);
    expect(LUCIDE_IDS.bus).not.toContain("rect:1");
    expect(LUCIDE_IDS["train-front"].every((id) => id === "path:1")).toBe(true);
  });
});
