import { describe, expect, test } from "vitest";
import {
  BAND_STOP_AMPLITUDE,
  bandDisplacement,
  bandPath,
  createBand,
  stepBand,
  straightBandPath,
  type BandState,
} from "../chainBand";

function simulate(band: BandState, seconds: number, dt = 1 / 60) {
  const frames = Math.ceil(seconds / dt);
  for (let frame = 0; frame < frames; frame += 1) stepBand(band, dt);
}

function simulateUntilStill(band: BandState, dt = 1 / 60): number {
  let frames = 0;
  while (stepBand(band, dt) && frames < 2000) frames += 1;
  return band.elapsed;
}

function controlPoints(path: string) {
  return [...path.matchAll(/Q ([\d.-]+) ([\d.-]+)/g)].map((treffer) => ({
    x: Number(treffer[1]),
    y: Number(treffer[2]),
  }));
}

describe("chainBand", () => {
  test("beim Anreissen ist die Mitte ausgelenkt, die Enden bleiben fest", () => {
    const band = createBand(0, 100, 200, 100);
    expect(band.amplitude).toBeGreaterThan(6);
    expect(bandDisplacement(band)).toBeCloseTo(band.amplitude, 5);

    const pfad = bandPath(band, 200, 200);
    expect(pfad.startsWith("M 0 50 Q ")).toBe(true);
    expect(pfad.endsWith(" L 100 50")).toBe(true);
    // Viele Stuetzpunkte fuer einen weichen Bogen.
    const punkte = controlPoints(pfad);
    expect(punkte.length).toBeGreaterThanOrEqual(30);
    // Die Mitte schwingt sichtbar nach unten (Normale zeigt nach unten).
    expect(Math.max(...punkte.map((punkt) => punkt.y))).toBeGreaterThan(53);
  });

  test("das Band schwingt zurueck und klingt langsam bis zur geraden Linie aus", () => {
    const band = createBand(0, 100, 200, 100);
    const start = bandDisplacement(band);

    // Nach einer halben Periode steht der Ausschlag auf der anderen Seite.
    simulate(band, 1 / (2 * band.frequency));
    expect(bandDisplacement(band)).toBeLessThan(-Math.abs(start) * 0.4);

    const dauer = simulateUntilStill(band);
    // Leicht und langsam: einige Sekunden, aber kein Dauerzustand.
    expect(dauer).toBeGreaterThan(3.5);
    expect(dauer).toBeLessThan(7);
    expect(Math.abs(bandDisplacement(band))).toBeLessThan(BAND_STOP_AMPLITUDE);

    // Danach ist es exakt die starre, gespannte Linie.
    expect(bandPath(band, 200, 200)).toBe(straightBandPath(0, 100, 200, 100, 200, 200));
  });

  test("ohne Anreissen steht sofort das gerade, gespannte Band", () => {
    const band = createBand(0, 100, 200, 100, { amplitude: 0 });
    expect(bandDisplacement(band)).toBe(0);
    expect(bandPath(band, 200, 200)).toBe("M 0 50 L 100 50");
  });

  test("die Startauslenkung bleibt zwischen den Grenzen", () => {
    expect(createBand(0, 0, 50, 0).amplitude).toBe(7);
    expect(createBand(0, 0, 1000, 0).amplitude).toBe(13);
  });
});
