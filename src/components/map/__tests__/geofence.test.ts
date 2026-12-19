import { describe, expect, test } from "vitest";
import { geofenceFeatureCollection } from "../geofence";
import { metersBetween } from "@/domain/companion";

function ringOf(collection: GeoJSON.FeatureCollection): Array<[number, number]> {
  const feature = collection.features[0];
  expect(feature?.geometry.type).toBe("Polygon");
  if (!feature || feature.geometry.type !== "Polygon") return [];
  return feature.geometry.coordinates[0] as Array<[number, number]>;
}

describe("geofenceFeatureCollection", () => {
  test("zeichnet einen geschlossenen Kreis in Metern um den Halt", () => {
    const center = { lat: 46.496637, lon: 11.358386 };
    const collection = geofenceFeatureCollection({
      ...center,
      radiusM: 120,
      inside: false,
    });
    expect(collection.features).toHaveLength(1);
    expect(collection.features[0].properties).toMatchObject({
      active: false,
      radiusM: 120,
    });

    const ring = ringOf(collection);
    expect(ring.length).toBeGreaterThan(16);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    for (const [lon, lat] of ring.slice(0, -1)) {
      const distance = metersBetween(center, { lat, lon });
      expect(distance).toBeGreaterThan(118);
      expect(distance).toBeLessThan(122);
    }
  });

  test("traegt den aktiven Zustand fuer die gruene Darstellung", () => {
    const collection = geofenceFeatureCollection({
      lat: 46.496637,
      lon: 11.358386,
      radiusM: 300,
      inside: true,
    });
    expect(collection.features[0].properties?.active).toBe(true);
  });

  test("zeichnet fuer jeden Halt einen eigenen Kreis", () => {
    const collection = geofenceFeatureCollection([
      { lat: 46.496637, lon: 11.358386, radiusM: 120, inside: true },
      { lat: 46.5, lon: 11.35, radiusM: 120, inside: false },
    ]);
    expect(collection.features).toHaveLength(2);
    expect(collection.features.map((feature) => feature.properties?.active)).toEqual([
      true,
      false,
    ]);
  });

  test("ist ohne Fangbereich leer", () => {
    expect(geofenceFeatureCollection(null).features).toEqual([]);
    expect(
      geofenceFeatureCollection({ lat: 46.5, lon: 11.35, radiusM: 0, inside: true })
        .features,
    ).toEqual([]);
  });
});
