import { afterEach, describe, expect, it, vi } from "vitest";
import {
  headingFromAbsoluteAlpha,
  headingFromOrientationEvent,
  normalizeHeading,
  requestCompassPermission,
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

describe("requestCompassPermission", () => {
  const original = Object.getOwnPropertyDescriptor(window, "DeviceOrientationEvent");

  function mitRequestPermission(antwort: () => Promise<string>) {
    Object.defineProperty(window, "DeviceOrientationEvent", {
      configurable: true,
      value: { requestPermission: antwort },
    });
  }

  afterEach(() => {
    if (original) Object.defineProperty(window, "DeviceOrientationEvent", original);
    else delete (window as unknown as { DeviceOrientationEvent?: unknown }).DeviceOrientationEvent;
  });

  it("fragt nach, wenn der Browser es verlangt", async () => {
    const requestPermission = vi.fn(async () => "granted");
    mitRequestPermission(requestPermission);
    expect(await requestCompassPermission()).toBe(true);
    expect(requestPermission).toHaveBeenCalledOnce();
  });

  it("behandelt den rohen Zustand 'prompt' NICHT als Ablehnung", async () => {
    /*
       Chromium antwortet mit "prompt" statt "granted"/"denied". Das als
       Ablehnung zu lesen liess den Kompass leer (im E2E gemessen 21.12.).
    */
    mitRequestPermission(async () => "prompt");
    expect(await requestCompassPermission()).toBe(true);
  });

  it("nur ein ausdrueckliches 'denied' blockiert", async () => {
    mitRequestPermission(async () => "denied");
    expect(await requestCompassPermission()).toBe(false);
  });

  it("ein Fehler in der Abfrage gilt als Ablehnung", async () => {
    mitRequestPermission(async () => {
      throw new Error("nicht aus einer Geste");
    });
    expect(await requestCompassPermission()).toBe(false);
  });

  it("ohne requestPermission ist keine Zustimmung noetig", async () => {
    Object.defineProperty(window, "DeviceOrientationEvent", {
      configurable: true,
      value: class {},
    });
    expect(await requestCompassPermission()).toBe(true);
  });
});
