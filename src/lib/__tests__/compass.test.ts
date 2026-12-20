import { describe, expect, it } from "vitest";
import {
  headingFromAbsoluteAlpha,
  headingFromOrientationEvent,
  normalizeHeading,
} from "../compass";

describe("normalizeHeading", () => {
  it("laesst Werte im Bereich 0–360 unveraendert", () => {
    expect(normalizeHeading(0)).toBe(0);
    expect(normalizeHeading(180)).toBe(180);
    expect(normalizeHeading(359)).toBe(359);
  });

  it("rollt negative und zu grosse Werte in den Kreis", () => {
    expect(normalizeHeading(-30)).toBe(330);
    expect(normalizeHeading(-360)).toBe(0);
    expect(normalizeHeading(390)).toBe(30);
    expect(normalizeHeading(720)).toBe(0);
  });
});

describe("headingFromAbsoluteAlpha", () => {
  it("rechnet alpha auf den Kurs um (360 - alpha)", () => {
    expect(headingFromAbsoluteAlpha(0, 0)).toBe(0);
    expect(headingFromAbsoluteAlpha(90, 0)).toBe(270);
    expect(headingFromAbsoluteAlpha(270, 0)).toBe(90);
  });

  it("ergaenzt die Bildschirmausrichtung", () => {
    // Querformat um 90°: die Oberkante des Bildschirms zeigt nach Osten.
    expect(headingFromAbsoluteAlpha(0, 90)).toBe(90);
  });

  it("liefert null ohne Sensorwert", () => {
    expect(headingFromAbsoluteAlpha(null, 0)).toBeNull();
    expect(headingFromAbsoluteAlpha(undefined, 0)).toBeNull();
    expect(headingFromAbsoluteAlpha(Number.NaN, 0)).toBeNull();
  });
});

describe("headingFromOrientationEvent", () => {
  it("nimmt den iOS-Kurs (webkitCompassHeading) direkt", () => {
    expect(
      headingFromOrientationEvent(
        { alpha: 123, absolute: true, webkitCompassHeading: 45 },
        0,
      ),
    ).toBe(45);
  });

  it("rechnet nur bei absoluter Quelle", () => {
    expect(
      headingFromOrientationEvent({ alpha: 90, absolute: false }, 0),
    ).toBeNull();
    expect(headingFromOrientationEvent({ alpha: 90, absolute: true }, 0)).toBe(
      270,
    );
  });

  it("ignoriert fehlende Werte", () => {
    expect(headingFromOrientationEvent({ alpha: null, absolute: true }, 0)).toBeNull();
  });
});
