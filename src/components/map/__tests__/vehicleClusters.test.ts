import { describe, expect, it } from "vitest";
import { clusterVehicles, clusterRadiusForZoom } from "../vehicleClusters";
import type { Vehicle } from "@/domain/vehicle";

const v = (id: string, lat: number, lon: number): Vehicle => ({
  id,
  line: "1",
  direction: "x",
  operator: "SASA",
  vehicleRef: id,
  lat,
  lon,
  delaySec: 0,
  nextStopRef: "it:22021:1:0:1",
  atStop: false,
  recordedAt: "2026-11-12T05:00:00Z",
  train: false,
});

/**
 * MapLibre clustert nur über seiner eigenen Datenquelle. Für die Prüfung in
 * jsdom (und um die Regel zu dokumentieren) hier dieselbe Rechnung, nur ohne
 * WebGL: Nachbarschaft im Pixelraum, Schwellwert in Pixeln je Zoomstufe.
 */
describe("clusterRadiusForZoom", () => {
  it("ist in der Uebersicht groeber als im Detail", () => {
    expect(clusterRadiusForZoom(9)).toBeGreaterThan(clusterRadiusForZoom(13));
    expect(clusterRadiusForZoom(13)).toBeGreaterThan(clusterRadiusForZoom(16));
  });

  it("gibt erst ab z15 0 zurueck — einzelne Fahrzeuge wie bei den Haltestellen", () => {
    expect(clusterRadiusForZoom(14)).toBeGreaterThan(0);
    expect(clusterRadiusForZoom(15)).toBe(0);
    expect(clusterRadiusForZoom(17)).toBe(0);
  });
});

describe("clusterVehicles", () => {
  // Ein Grad Breite ≈ 111 320 m; bei z12 und 46,5° sind ~50 m etwa 11 px.
  it("fasst nahe Fahrzeuge zusammen", () => {
    const nahe = [v("a", 46.5, 11.3), v("b", 46.5004, 11.3)];
    const clusters = clusterVehicles(nahe, 12);
    expect(clusters).toHaveLength(1);
    expect(clusters[0].count).toBe(2);
  });

  it("trennt weit auseinanderliegende Fahrzeuge", () => {
    const weit = [v("a", 46.5, 11.3), v("b", 46.52, 11.35)];
    expect(clusterVehicles(weit, 12)).toHaveLength(2);
  });

  it("liefert fuer jedes einzeln gezeigte Fahrzeug das Fahrzeug selbst", () => {
    const single = clusterVehicles([v("a", 46.5, 11.3)], 16);
    expect(single[0].vehicle?.id).toBe("a");
  });

  it("mittelt die Position eines Clusters", () => {
    const clusters = clusterVehicles([v("a", 46.5, 11.3), v("b", 46.5004, 11.3)], 12);
    expect(clusters[0].lat).toBeCloseTo(46.5002, 4);
    expect(clusters[0].lon).toBeCloseTo(11.3, 4);
  });
});
