import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import type * as ml from "maplibre-gl";

/**
 * Die Kartenbedienung ist MapLibres eigene. Geprueft wird das, was uns gehoert:
 * wo die Controls landen, dass sie unsere Beschriftung tragen, dass Fix und
 * Fehler beim Aufrufer ankommen und dass der Abbau sie wieder entfernt.
 */

const controls: Array<{
  art: string;
  options: unknown;
  handlers: Map<string, (event: unknown) => void>;
  on: ReturnType<typeof vi.fn>;
  off: ReturnType<typeof vi.fn>;
}> = [];

vi.mock("maplibre-gl", async () => {
  const actual = await vi.importActual<typeof import("maplibre-gl")>("maplibre-gl");
  class FakeControl {
    options: unknown;
    handlers = new Map<string, (event: unknown) => void>();
    on = vi.fn((typ: string, fn: (event: unknown) => void) => {
      this.handlers.set(typ, fn);
    });
    off = vi.fn((typ: string) => {
      this.handlers.delete(typ);
    });
    constructor(options: unknown) {
      this.options = options;
      controls.push({
        art: new.target.name,
        options,
        handlers: this.handlers,
        on: this.on,
        off: this.off,
      });
    }
  }
  class NavigationControl extends FakeControl {}
  class GeolocateControl extends FakeControl {}
  return { ...actual, NavigationControl, GeolocateControl };
});

import { useMapControls } from "../useMapControls";

function fakeMap() {
  const container = document.createElement("div");

  const added: Array<{ control: unknown; position: string }> = [];
  const removed: unknown[] = [];
  const map = {
    getContainer: () => container,
    addControl: (control: unknown, position: string) => {
      added.push({ control, position });
    },
    removeControl: (control: unknown) => {
      removed.push(control);
    },
  } as unknown as ml.Map;

  return { map, added, removed };
}

beforeEach(() => {
  controls.length = 0;
});

describe("useMapControls", () => {
  it("setzt Zoom/Kompass und Standort unten rechts ueber die Attribution", () => {
    const { map, added } = fakeMap();
    renderHook(() => useMapControls(map, {}));

    expect(added).toHaveLength(2);
    expect(added.map((entry) => entry.position)).toEqual(["bottom-right", "bottom-right"]);
    expect(controls.map((entry) => entry.art)).toEqual(["NavigationControl", "GeolocateControl"]);
  });

  it("schaltet kein Dauerfolgen und keinen zweiten Standortpunkt ein", () => {
    /*
      Der Punkt der Karte kommt aus `useMapUserLocation` (er haengt auch am
      Fahrtbegleiter). Ein zweiter blauer Punkt waere genau die Doppelung, die
      die frueher eigene Knopfreihe hatte.
    */
    const { map } = fakeMap();
    renderHook(() => useMapControls(map, {}));

    const geolocate = controls.find((entry) => entry.art === "GeolocateControl");
    expect(geolocate?.options).toMatchObject({
      trackUserLocation: false,
      showUserLocation: false,
      positionOptions: { enableHighAccuracy: true, maximumAge: 0, timeout: 10_000 },
    });
  });

  it("meldet den Fix an den Aufrufer — die Kamera faehrt das Control", () => {
    const onLocateFix = vi.fn();
    const { map } = fakeMap();
    renderHook(() => useMapControls(map, { onLocateFix }));

    const geolocate = controls.find((entry) => entry.art === "GeolocateControl");
    geolocate?.handlers.get("geolocate")?.({
      coords: { latitude: 46.4972, longitude: 11.3506, accuracy: 10 },
    });

    expect(onLocateFix).toHaveBeenCalledWith({ lat: 46.4972, lon: 11.3506 });
  });

  it("meldet einen gescheiterten Ortungsversuch", () => {
    const onLocateError = vi.fn();
    const { map } = fakeMap();
    renderHook(() => useMapControls(map, { onLocateError }));

    const geolocate = controls.find((entry) => entry.art === "GeolocateControl");
    geolocate?.handlers.get("error")?.({ code: 3, message: "Timeout" });

    expect(onLocateError).toHaveBeenCalledOnce();
  });

  it("raeumt beim Abbau ab", () => {
    const { map, added, removed } = fakeMap();
    const { unmount } = renderHook(() => useMapControls(map, {}));

    unmount();

    expect(removed).toHaveLength(added.length);
    for (const entry of added) expect(removed).toContain(entry.control);
  });

  it("vertraegt einen Abbau nach der Karte (removeControl wirft dann)", () => {
    /*
      Beim Verlassen der Seite raeumt `useMapInstance` die Karte zuerst ab. Der
      Hook darf dann nicht mit einer Ausnahme aus dem Cleanup fliegen.
    */
    const { map } = fakeMap();
    (map as unknown as { removeControl: () => void }).removeControl = () => {
      throw new Error("Map is already removed");
    };
    const { unmount } = renderHook(() => useMapControls(map, {}));

    expect(() => unmount()).not.toThrow();
  });
});
