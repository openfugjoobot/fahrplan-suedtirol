import { describe, expect, it } from "vitest";
import { vehiclesToFeatures, vehiclesSourceSpec } from "../vehiclesLayers";
import type { Vehicle } from "@/domain/vehicle";

const bus: Vehicle = {
  id: "a",
  line: "313",
  direction: "Pflersch",
  operator: "RAI",
  vehicleRef: "5318",
  lat: 46.9176,
  lon: 11.4442,
  delaySec: 30,
  nextStopRef: "it:22021:1391:0:7939",
  atStop: false,
  recordedAt: "2026-11-11T18:10:42Z",
  train: false,
};

describe("vehiclesToFeatures", () => {
  it("macht aus jedem Fahrzeug ein Punkt-Feature mit Position in lon/lat", () => {
    const collection = vehiclesToFeatures([bus]);
    expect(collection.type).toBe("FeatureCollection");
    expect(collection.features).toHaveLength(1);
    const feature = collection.features[0];
    expect(feature.geometry).toEqual({ type: "Point", coordinates: [11.4442, 46.9176] });
    expect(feature.id).toBe("a");
    expect(feature.properties.line).toBe("313");
    expect(feature.properties.train).toBe(false);
  });

  it("faerbte Zuege anders als Busse", () => {
    const { features } = vehiclesToFeatures([bus, { ...bus, id: "b", train: true }]);
    expect(features[0].properties.color).not.toBe(features[1].properties.color);
  });

  it("gibt ohne Fahrzeuge eine leere Sammlung", () => {
    expect(vehiclesToFeatures([])).toEqual({ type: "FeatureCollection", features: [] });
  });
});

describe("vehiclesSourceSpec", () => {
  it("clustert nicht und startet leer", () => {
    const spec = vehiclesSourceSpec();
    expect(spec.type).toBe("geojson");
    expect(spec.data.features).toEqual([]);
  });
});
