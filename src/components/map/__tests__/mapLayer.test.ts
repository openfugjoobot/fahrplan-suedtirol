import { describe, expect, test } from "vitest";
import { LOCATION_FOCUS_ZOOM, STOP_FOCUS_ZOOM, STOPS_ZOOM } from "../mapLayer";

/**
 * Fokus-Zoomstufen. Die Steig-Ebene (`platform-link`/`platform-pin`/
 * `platform-label`) hat `minzoom: 15` — der Haltestellen-Fokus muss also
 * mindestens so nah heranziehen, damit die Steige ueberhaupt sichtbar sind.
 */
describe("Fokus-Zoomstufen", () => {
  test("Haltestelle zeigt die Steige", () => {
    expect(STOP_FOCUS_ZOOM).toBeGreaterThanOrEqual(15);
    expect(STOP_FOCUS_ZOOM).toBeGreaterThan(STOPS_ZOOM);
  });

  test("Standort ist eine Stufe weiter als die Haltestelle (mehr Umgebung)", () => {
    expect(LOCATION_FOCUS_ZOOM).toBeLessThan(STOP_FOCUS_ZOOM);
    expect(STOP_FOCUS_ZOOM - LOCATION_FOCUS_ZOOM).toBe(1);
  });
});
