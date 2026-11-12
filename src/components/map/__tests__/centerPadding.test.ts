import { describe, expect, it } from "vitest";
import { centerPadding } from "../centerPadding";

/**
 * Ein angetipptes Fahrzeug soll ins Bild rücken — in das Feld, das nicht von
 * Suchspalte und Blatt verdeckt ist (Wunsch 12.11.).
 */
describe("centerPadding", () => {
  const box = { width: 1200, height: 900 };

  it("lässt links Platz für die Suchspalte", () => {
    const pad = centerPadding(box, { left: 360, top: 0, bottom: 0 }, 900);
    expect(pad.left).toBe(352);
  });

  it("lässt unten Platz für das Blatt", () => {
    const pad = centerPadding(box, { left: 0, top: 0, bottom: 380 }, 380);
    // Zielpunkt über dem Blatt: Abstand vom unteren Rand = Höhe - Blattkante.
    expect(pad.bottom).toBe(520);
  });

  it("ohne Panels bleibt die Mitte die Mitte", () => {
    const pad = centerPadding(box, { left: 0, top: 0, bottom: 900 }, 900);
    expect(pad).toEqual({ left: 0, right: 8, top: 0, bottom: 0 });
  });

  it("wird nie negativ", () => {
    const pad = centerPadding(box, { left: 2, top: 0, bottom: 0 }, 1200);
    expect(pad.left).toBe(0);
    expect(pad.bottom).toBe(0);
  });

  it("achtet auf den oberen Rand", () => {
    const pad = centerPadding(box, { left: 0, top: 56, bottom: 900 }, 900);
    expect(pad.top).toBe(56);
  });
});
