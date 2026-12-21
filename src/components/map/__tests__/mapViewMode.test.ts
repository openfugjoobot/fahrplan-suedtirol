import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAP_VIEW_MODE,
  MAP_VIEW_MODES,
  mapViewModeSpec,
  nextMapViewMode,
} from "../mapViewMode";

describe("nextMapViewMode", () => {
  it("schaltet weiter und faengt nach dem letzten wieder von vorn an", () => {
    expect(nextMapViewMode("north")).toBe("heading");
    expect(nextMapViewMode("heading")).toBe("north");
  });

  it("durchlaeuft die ganze Reihe", () => {
    let mode = DEFAULT_MAP_VIEW_MODE;
    const gesehen = new Set([mode]);
    for (let i = 0; i < MAP_VIEW_MODES.length - 1; i += 1) {
      mode = nextMapViewMode(mode);
      gesehen.add(mode);
    }
    expect(gesehen.size).toBe(MAP_VIEW_MODES.length);
    // Nach der Reihe beginnt es wieder von vorn.
    expect(nextMapViewMode(mode)).toBe(DEFAULT_MAP_VIEW_MODE);
  });
});

describe("mapViewModeSpec", () => {
  it("sperrt das Drehen per Geste: der Modus gibt die Ausrichtung vor", () => {
    for (const entry of MAP_VIEW_MODES) {
      expect(mapViewModeSpec(entry.id).rotationLocked).toBe(true);
    }
  });

  it("faellt bei unbekanntem Modus auf den ersten Eintrag zurueck", () => {
    expect(mapViewModeSpec("nordpol" as never).id).toBe(MAP_VIEW_MODES[0].id);
  });
});
