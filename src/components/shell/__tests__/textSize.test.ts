import { beforeEach, describe, expect, it } from "vitest";
import { APP_PATH_PATTERN, TEXT_SIZE_KEY, applyStoredTextSize, applyTextSize } from "../textSize";

describe("textSize", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.textSize;
  });

  it("setzt die Stufe am <html>", () => {
    applyTextSize("large");
    expect(document.documentElement.dataset.textSize).toBe("large");
  });

  it("wendet die gespeicherte Stufe an", () => {
    window.localStorage.setItem(TEXT_SIZE_KEY, "small");
    applyStoredTextSize();
    expect(document.documentElement.dataset.textSize).toBe("small");
  });

  it("uebernimmt eine alte sta-mbk-Schriftgroesse", () => {
    window.localStorage.setItem("sta-mbk:text-size", "large");
    applyStoredTextSize();
    expect(document.documentElement.dataset.textSize).toBe("large");
    expect(window.localStorage.getItem(TEXT_SIZE_KEY)).toBe("large");
    expect(window.localStorage.getItem("sta-mbk:text-size")).toBeNull();
  });

  it("faellt ohne gueltige Wahl auf normal zurueck", () => {
    window.localStorage.setItem(TEXT_SIZE_KEY, "riesig");
    applyStoredTextSize();
    expect(document.documentElement.dataset.textSize).toBe("normal");
  });

  it("skaliert nur die Auskunft, nicht die Landing Page", () => {
    for (const pfad of ["/de/fahrplan", "/it/orari", "/en/timetable"]) {
      expect(APP_PATH_PATTERN.test(pfad), pfad).toBe(true);
    }
    for (const pfad of ["/de", "/de/landing", "/it/landing", "/en"]) {
      expect(APP_PATH_PATTERN.test(pfad), pfad).toBe(false);
    }
  });
});
