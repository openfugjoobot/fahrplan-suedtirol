import { describe, expect, it } from "vitest";
import { settleAppLayers } from "../hooks/useMapLayers";

/**
 * `settleAppLayers` haengt die App-Layer von unten nach oben an. Die
 * Fahrzeugmarker muessen dabei ganz oben landen: sonst legt sich die
 * Verbindungslinie ueber Busse und Zuege (gemeldet 18.12.).
 */
function fakeMap(start: string[]) {
  const layers = [...start];
  const map = {
    getLayer: (id: string) => (layers.includes(id) ? {} : undefined),
    moveLayer: (id: string) => {
      const index = layers.indexOf(id);
      if (index < 0) return;
      layers.splice(index, 1);
      layers.push(id);
    },
  };
  return { map: map as unknown as Parameters<typeof settleAppLayers>[0], layers };
}

describe("settleAppLayers", () => {
  it("legt Fahrzeuge ueber die Verbindungslinie", () => {
    const { map, layers } = fakeMap([
      "vehicles-dot",
      "vehicles-label",
      "vehicles-halo",
      "vehicles-cluster",
      "vehicles-cluster-label",
      "route-line",
      "route-stops",
      "stops-label",
    ]);
    settleAppLayers(map);
    const route = layers.indexOf("route-line");
    const stops = layers.indexOf("route-stops");
    for (const id of [
      "vehicles-halo",
      "vehicles-dot",
      "vehicles-label",
      "vehicles-cluster",
      "vehicles-cluster-label",
    ]) {
      expect(layers.indexOf(id), id).toBeGreaterThan(route);
      expect(layers.indexOf(id), id).toBeGreaterThan(stops);
    }
  });
});
