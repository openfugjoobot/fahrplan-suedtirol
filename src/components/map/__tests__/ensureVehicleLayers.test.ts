import { describe, expect, it } from "vitest";
import type * as ml from "maplibre-gl";
import { LIGHT } from "../styles/palette.generated";
import { ensureVehicleLayers } from "../vehiclesLayers";
import {
  VEHICLE_MIN_ZOOM,
  VEHICLES_DOT_LAYER,
  VEHICLES_HALO_LAYER,
  VEHICLES_LABEL_LAYER,
  VEHICLES_SOURCE,
} from "../vehiclesLayers";

/**
 * Ein stil-neutraler Karten-Stub: zählt, was angelegt wird, und vergisst alles
 * bei `clearStyle` — genau wie MapLibre bei `setStyle`.
 */
function fakeMap() {
  const sources = new Set<string>();
  const layers = new Set<string>();
  const map = {
    addSource: (id: string) => sources.add(id),
    getSource: (id: string) => (sources.has(id) ? {} : undefined),
    addLayer: (spec: { id: string }) => layers.add(spec.id),
    getLayer: (id: string) => (layers.has(id) ? {} : undefined),
    clearStyle: () => {
      sources.clear();
      layers.clear();
    },
  };
  return { map: map as unknown as ml.Map, sources, layers };
}

describe("ensureVehicleLayers", () => {
  it("legt Quelle und drei Layer an", () => {
    const { map, sources, layers } = fakeMap();
    ensureVehicleLayers(map, LIGHT);
    expect(sources.has(VEHICLES_SOURCE)).toBe(true);
    expect([...layers]).toEqual(
      expect.arrayContaining([VEHICLES_HALO_LAYER, VEHICLES_DOT_LAYER, VEHICLES_LABEL_LAYER]),
    );
  });

  it("legt nach einem Stilwechsel alles wieder an", () => {
    const { map, sources, layers } = fakeMap();
    ensureVehicleLayers(map, LIGHT);
    // setStyle: MapLibre wirft Quellen und Layer weg.
    (map as unknown as { clearStyle: () => void }).clearStyle();
    expect(sources.size).toBe(0);
    ensureVehicleLayers(map, LIGHT);
    expect(sources.has(VEHICLES_SOURCE)).toBe(true);
    expect(layers.has(VEHICLES_DOT_LAYER)).toBe(true);
  });

  it("legt nichts doppelt an", () => {
    const { map } = fakeMap();
    let added = 0;
    const original = (map as unknown as { addLayer: (s: { id: string }) => void }).addLayer;
    (map as unknown as { addLayer: unknown }).addLayer = (spec: { id: string }) => {
      added += 1;
      original(spec);
    };
    ensureVehicleLayers(map, LIGHT);
    ensureVehicleLayers(map, LIGHT);
    // 3 Layer fuer Einzelfahrzeuge + 2 fuer Sammelpunkte.
    expect(added).toBe(5);
  });

  it("blendet Fahrzeuge unter z11 aus", () => {
    const specs: Array<{ id: string; minzoom?: number }> = [];
    const map = {
      getSource: () => undefined,
      addSource: () => {},
      getLayer: () => undefined,
      addLayer: (spec: { id: string; minzoom?: number }) => specs.push(spec),
    } as unknown as ml.Map;
    ensureVehicleLayers(map, LIGHT);
    expect(specs.length).toBeGreaterThan(0);
    for (const spec of specs) {
      expect(spec.minzoom, spec.id).toBe(VEHICLE_MIN_ZOOM);
    }
  });
});
