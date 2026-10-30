import { describe, expect, test } from "vitest";
import { MAX_BOTTOM_SHARE, clampBottomInset, fitPadding, focusX } from "@/components/map/fitPadding";

const box = { width: 1000, height: 1000 };

describe("clampBottomInset", () => {
  test("unten nie mehr als MAX_BOTTOM_SHARE der Hoehe", () => {
    expect(clampBottomInset(700, 1000)).toBe(550);
    expect(clampBottomInset(250, 1000)).toBe(250);
  });

  test("ohne Wert oder negativ ist es 0", () => {
    expect(clampBottomInset(undefined, 1000)).toBe(0);
    expect(clampBottomInset(-40, 1000)).toBe(0);
  });
});

describe("fitPadding", () => {
  test("Route zwischen Maske und Sheet zentrieren, nicht in der Kartenmitte", () => {
    const pad = fitPadding(box, { left: 0, top: 200, bottom: 300 });
    // Streifen: 204 ... 700, Mitte 452.
    expect(pad.strip).toEqual({ top: 204, bottom: 700 });
    expect(pad.centerY).toBe(452);
    /*
      Unterer Rand so, dass das Fit-Rechteck (MapLibre spiegelt den oberen
      Rand bei ungleichen Raendern) in der Streifenmitte landet:
      bottom = height + top - 2 * centerY = 1000 + 204 - 904 = 300.
      Die fruehere Erwartung `1000 - 452` setzte `top == 0` voraus und liess
      die Route 63 px unter der Streifenmitte landen (gemessen 29.10.).
    */
    expect(pad.bottomRight).toEqual([8, 1000 + 204 - 2 * 452]);
  });

  test("unterer Rand deckelt sich selbst bei ganz offenem Sheet", () => {
    const pad = fitPadding(box, { left: 0, top: 0, bottom: 900 });
    // Deckelung greift (900 -> 550), Streifen 4 ... 450.
    expect(pad.strip.bottom).toBe(450);
    // Mitte 227, aber nie unter die Kartenmitte gedrueckt.
    expect(pad.centerY).toBe(227);
    expect(pad.bottomRight[1]).toBe(550);
  });

  test("Desktop: Suchspalte schiebt den linken Rand", () => {
    const pad = fitPadding(box, { left: 888, top: 0, bottom: 0 });
    expect(pad.topLeft[0]).toBe(888 + 8);
  });

  test("ohne Insets bleibt ein Streifen mit Luft uebrig", () => {
    const pad = fitPadding(box, { left: 0, top: 0, bottom: 0 });
    expect(pad.strip.top).toBe(4);
    expect(pad.strip.bottom).toBe(1000);
  });

  test("schmaler Ausschnitt: Streifen behaelt Mindesthöhe", () => {
    const pad = fitPadding({ width: 400, height: 300 }, { left: 0, top: 260, bottom: 300 });
    expect(pad.strip.bottom).toBeGreaterThan(pad.strip.top);
  });
});

describe("focusX", () => {
  test("Mitte der Flaeche rechts der Suchspalte", () => {
    // links 888 + 12 = 900, rechts 988 -> Mitte 944.
    expect(focusX(box, 888)).toBe(944);
  });

  test("mobil ohne Suchspalte: Mitte der Karte", () => {
    expect(focusX(box, 0)).toBe(12 + (1000 - 24) / 2);
  });

  test("sehr schmale Flaeche behaelt 80 px", () => {
    expect(focusX({ width: 100, height: 100 }, 0)).toBe(12 + 40);
  });
});

test("MAX_BOTTOM_SHARE laesst das Sheet ueber die Haelfte belegen", () => {
  /*
    0.3 war zu knapp: das Blatt steht mobil bei `peek` schon auf rund der
    Haelfte, das Einpassen rechnete aber mit 30 % — die Route verschwand unten
    unter der Kante (gemeldet 30.10.).
  */
  expect(MAX_BOTTOM_SHARE).toBe(0.55);
});
