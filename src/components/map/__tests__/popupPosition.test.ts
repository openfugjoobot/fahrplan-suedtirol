import { describe, expect, test } from "vitest";
import { isNegligible, panDelta, popupCenterTarget, stopTargetY } from "@/components/map/popupPosition";

const strip = { top: 200, bottom: 800 };

describe("stopTargetY", () => {
  test("Marker in die Streifenmitte", () => {
    expect(stopTargetY(strip)).toBe(500);
  });

  test("nie naeher als 40 px an die Suchmaske", () => {
    expect(stopTargetY({ top: 200, bottom: 260 })).toBe(240);
  });

  test("nie naeher als 24 px an das Sheet", () => {
    expect(stopTargetY({ top: 740, bottom: 800 })).toBe(780);
  });
});

describe("stopTargetY mit Popover-Hoehe", () => {
  test("ohne Hoehe bleibt es bei der Streifenmitte", () => {
    expect(stopTargetY(strip)).toBe(500);
  });

  test("Popover, das ueber die Mitte hinausragt, schiebt den Marker nach unten", () => {
    // Streifen 200–800, Popover 470 hoch + 10 px Abstand -> Kopf muesste bei
    // 680 aufhoeren, damit er unter der Maske steht.
    expect(stopTargetY(strip, 470)).toBe(680);
  });

  test("kurzes Popover aendert nichts", () => {
    expect(stopTargetY(strip, 120)).toBe(500);
  });

  test("Popover hoeher als der Streifen: Marker bleibt so tief wie moeglich", () => {
    expect(stopTargetY({ top: 200, bottom: 400 }, 500)).toBe(376);
  });
});

describe("panDelta", () => {
  test("Marker auf die Strecke ziehen und waagerecht zentrieren", () => {
    // Marker bei y=700, Ziel 500 -> dy = 200 (Karte schiebt nach unten,
    // Marker wandert nach oben).
    expect(panDelta({ x: 600, y: 700 }, { width: 1000 }, 500)).toEqual({ dx: 100, dy: 200 });
  });

  test("vernachlaessigbare Bewegung wird erkannt", () => {
    expect(isNegligible({ dx: 1, dy: -1 })).toBe(true);
    expect(isNegligible({ dx: 3, dy: 0 })).toBe(false);
  });
});

describe("popupCenterTarget", () => {
  test("Popover-Kopf muss unter die Suchmaske passen", () => {
    // minY = 200 + 260 + 10 = 470, Mitte 500 -> Mitte gilt.
    expect(popupCenterTarget(strip, 260)).toBe(500);
  });

  test("hohes Popover schiebt das Ziel nach unten", () => {
    // minY = 200 + 420 + 10 = 630, Mitte 500 -> minY gewinnt.
    expect(popupCenterTarget(strip, 420)).toBe(630);
  });

  test("kurzes Popover bleibt in der Streifenmitte", () => {
    expect(popupCenterTarget(strip, 120)).toBe(500);
  });

  test("nie unter die Unterkante des Streifens", () => {
    expect(popupCenterTarget({ top: 200, bottom: 320 }, 400)).toBe(296);
  });
});
