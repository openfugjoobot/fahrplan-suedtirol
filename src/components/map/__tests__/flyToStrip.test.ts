import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Map as LeafletMap } from "leaflet";
import { flyToStrip } from "@/components/map/strip";

/**
 * Minimaler Karten-Ersatz: nur die Methoden, die `flyToStrip` anfasst.
 * Damit laesst sich pruefen, welche Stufe die Kamera zielt — ohne Leaflet und
 * ohne DOM.
 */
function fakeMap(zoom: number) {
  const calls: Array<{ zoom: number; center: unknown }> = [];
  const map = {
    getSize: () => ({ x: 400, y: 800 }),
    getZoom: () => zoom,
    getMinZoom: () => 3,
    getMaxZoom: () => 19,
    project: (latlng: [number, number], z: number) => ({ x: latlng[0] * z, y: latlng[1] * z, subtract: (o: [number, number]) => ({ x: latlng[0] * z - o[0], y: latlng[1] * z - o[1] }) }),
    unproject: (point: unknown, z: number) => ({ z, point }),
    stop: vi.fn(),
    setView: (center: unknown, z: number) => calls.push({ zoom: z, center }),
    flyTo: (center: unknown, z: number) => calls.push({ zoom: z, center }),
  };
  return { map: map as unknown as LeafletMap, calls };
}

/*
  `reducedMotion()` fragt die Medienabfrage — in jsdom gibt es sie nicht.
  Hier ausdruecklich „keine Bewegungssperre", damit die animierte Fahrt geprueft
  wird (der Test setzt `setView` und `flyTo` auf dieselbe Liste).
*/
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const coords = { lat: 46.5, lon: 11.35 };
const strip = { top: 100, bottom: 600 };

describe("flyToStrip", () => {
  test("ohne Zielstufe bleibt der Zoom, wo er ist", () => {
    const { map, calls } = fakeMap(13);
    flyToStrip(map, coords, null, strip, 200);
    expect(calls).toHaveLength(1);
    expect(calls[0].zoom).toBe(13);
  });

  test("mit Zielstufe wird sie gesetzt", () => {
    const { map, calls } = fakeMap(13);
    flyToStrip(map, coords, 16, strip, 200);
    expect(calls[0].zoom).toBe(16);
  });

  test("Zielstufe wird auf die Kartengrenzen geklemmt", () => {
    const { map, calls } = fakeMap(13);
    flyToStrip(map, coords, 42, strip, 200);
    expect(calls[0].zoom).toBe(19);
  });
});
