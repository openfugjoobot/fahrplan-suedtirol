import { beforeEach, describe, expect, it } from "vitest";
import { TEXT_SIZE_KEY, applyStoredTextSize, applyTextSize } from "../textSize";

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

  it("faellt ohne gueltige Wahl auf normal zurueck", () => {
    window.localStorage.setItem(TEXT_SIZE_KEY, "riesig");
    applyStoredTextSize();
    expect(document.documentElement.dataset.textSize).toBe("normal");
  });
});
