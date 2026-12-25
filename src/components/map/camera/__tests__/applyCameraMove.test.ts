import { describe, expect, test, vi } from "vitest";
import { FLIGHT_CURVE, FLIGHT_SPEED, applyCameraMove, flyToNative } from "../apply";

/**
 * Der Regressions-Test fuer die Kamera-Fahrt.
 *
 * Anlass (25.12., gebaute Karte): Einpassen sprang bei weiten Verbindungen
 * direkt ans Ziel, waehrend der Standort-Knopf ruhig fuhr. Ursache war
 * `maxDuration: 950` — MapLibre setzt bei `duration > maxDuration` die Dauer
 * auf 0, ein Deckel ist das nicht. Dazu kam eine eigene Ease-in-out-Kurve, die
 * in den ersten 100 ms nur 7 % der Strecke zuruecklegte.
 *
 * Die Tests hier pruefen das Options-Objekt, weil sich die Bewegung im
 * Unit-Test nicht messen laesst (MapLibre braucht WebGL).
 */

function fakeMap(zoom = 13) {
  return {
    getZoom: () => zoom,
    flyTo: vi.fn(),
    easeTo: vi.fn(),
  };
}

describe("applyCameraMove", () => {
  test("faehrt mit MapLibres Kurve und etwas mehr Tempo (1.42 / 1.8)", () => {
    const map = fakeMap();
    expect(applyCameraMove(map as never, { kind: "fly", center: [11.35, 46.5], zoom: 12 })).toBe(true);

    expect(map.flyTo).toHaveBeenCalledTimes(1);
    expect(map.flyTo).toHaveBeenCalledWith({
      center: [11.35, 46.5],
      zoom: 12,
      curve: 1.42,
      speed: 1.8,
    });
    // Kurve und Tempo sind festgelegt: Kurve = MapLibres Vorgabe, Tempo
    // bewusst die Haelfte schneller (Wunsch 25.12.).
    expect(FLIGHT_CURVE).toBe(1.42);
    expect(FLIGHT_SPEED).toBe(1.8);
  });

  test("kein maxDuration: das laesst MapLibre springen statt fahren", () => {
    const map = fakeMap();
    applyCameraMove(map as never, { kind: "fly", center: [11.35, 46.5], zoom: 12 });
    const options = map.flyTo.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(options).not.toHaveProperty("maxDuration");
  });

  test("keine eigene easing und kein essential: MapLibre entscheidet beides", () => {
    const map = fakeMap();
    applyCameraMove(map as never, { kind: "fly", center: [11.35, 46.5], zoom: 12 });
    const options = map.flyTo.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(options).not.toHaveProperty("easing");
    expect(options).not.toHaveProperty("duration");
    /*
      Ohne `essential` beachtet `flyTo` „Bewegung reduzieren" selbst
      (MapLibre faehrt dann mit Dauer 0). Mit dem Kennzeichen wuerde es das
      ignorieren.
    */
    expect(options).not.toHaveProperty("essential");
    expect(map.easeTo).not.toHaveBeenCalled();
  });

  test("keine Bewegung, wenn das Ziel schon steht", () => {
    const map = fakeMap();
    expect(applyCameraMove(map as never, { kind: "none" })).toBe(false);
    expect(map.flyTo).not.toHaveBeenCalled();
  });
});

describe("flyToNative", () => {
  test("ohne Zoom bleibt die Stufe (wie beim Standort-Knopf)", () => {
    const map = fakeMap(14.5);
    flyToNative(map as never, [11.16, 46.67]);
    expect(map.flyTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: [11.16, 46.67], zoom: 14.5 }),
    );
  });

  test("mit Zoom faehrt es auf die gewuenschte Stufe", () => {
    const map = fakeMap(14.5);
    flyToNative(map as never, [11.16, 46.67], 16);
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 16 }));
  });
});
