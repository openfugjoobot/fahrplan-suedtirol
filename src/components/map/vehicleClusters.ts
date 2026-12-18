import type { Vehicle } from "@/domain/vehicle";

/**
 * Fahrzeug-Cluster für die Karte.
 *
 * Warum überhaupt eigene Rechnung: MapLibre clustert GEOJSON-Quellen nur
 * serverseitig in der Quelle (`cluster: true`), und dann liefert es nur
 * Mittelpunkt und Anzahl — kein Symbol mit der Liniennummer und kein
 * Popup je Fahrzeug. Weil der Feed jede Position schon in Pixeln hat, reicht
 * eine Nachbarschaftsrechnung im Pixelraum: Fahrzeuge, deren Punkte
 * näher als der Schwellwert liegen, werden zu einem Cluster.
 *
 * Dieselbe Rechnung wird in der Karte benutzt, damit ein Klick auf einen
 * Cluster und ein Klick auf ein Einzelfahrzeug durch dieselbe Logik gehen.
 */

/** Anzeigepunkt: Einzelfahrzeug oder Sammelpunkt. */
export interface VehicleCluster {
  /** Eindeutig je Tick; nicht über Ticks hinweg stabil. */
  key: string;
  lat: number;
  lon: number;
  /** Anzahl der Fahrzeuge im Cluster (1 = Einzelfahrzeug). */
  count: number;
  /** Gesetzt, wenn `count === 1`. */
  vehicle: Vehicle | null;
  /** Die Fahrzeuge des Clusters — für das Popup einer Sammlung. */
  members: Vehicle[];
}

/**
 * Schwellwert in Pixeln je Zoomstufe.
 *
 * Unter z10 liegt fast alles übereinander; dort lohnt kein Einzelpunkt (und
 * die Layer sind ohnehin unsichtbar). Ab z15 stehen die Fahrzeuge einzeln —
 * dieselbe Stufe wie bei den Haltestellen (Wunsch 19.12.: angleichen).
 */
export function clusterRadiusForZoom(zoom: number): number {
  if (zoom >= 15) return 0;
  if (zoom >= 13) return 26;
  if (zoom >= 11) return 34;
  return 40;
}

/** Meter je Pixel auf halber Höhe Südtirols (~46,5°). */
export function metersPerPixel(lat: number, zoom: number): number {
  return (156_543 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}

/**
 * Fahrzeuge zu Anzeigepunkten zusammenfassen.
 *
 * Greedy in Feed-Reihenfolge: das erste Fahrzeug einer Gruppe bestimmt den
 * Mittelpunkt, jedes weitere innerhalb des Radius zählt dazu. Greedy ist
 * hier bewusst — eine optimale Partitionierung schwankte von Tick zu Tick,
 * und dann sprängen die Cluster sichtbar.
 */
export function clusterVehicles(vehicles: Vehicle[], zoom: number): VehicleCluster[] {
  const radius = clusterRadiusForZoom(zoom);
  if (radius === 0) {
    return vehicles.map((vehicle) => ({
      key: `v:${vehicle.id}`,
      lat: vehicle.lat,
      lon: vehicle.lon,
      count: 1,
      vehicle,
      members: [vehicle],
    }));
  }

  const latMid = vehicles.length
    ? vehicles.reduce((sum, entry) => sum + entry.lat, 0) / vehicles.length
    : 46.5;
  const mPerPx = metersPerPixel(latMid, zoom);
  const metersPerDegreeLat = 111_320;
  const latTolerance = (radius * mPerPx) / metersPerDegreeLat;
  const lonTolerance = latTolerance / Math.cos((latMid * Math.PI) / 180);

  const clusters: VehicleCluster[] = [];
  for (const vehicle of vehicles) {
    const treffer = clusters.find(
      (cluster) =>
        Math.abs(cluster.lat - vehicle.lat) <= latTolerance &&
        Math.abs(cluster.lon - vehicle.lon) <= lonTolerance,
    );
    if (!treffer) {
      clusters.push({
        key: `v:${vehicle.id}`,
        lat: vehicle.lat,
        lon: vehicle.lon,
        count: 1,
        vehicle,
        members: [vehicle],
      });
      continue;
    }
    treffer.members.push(vehicle);
    treffer.count += 1;
    // Mittelpunkt nachziehen, damit der Sammelpunkt in der Gruppe liegt.
    treffer.lat += (vehicle.lat - treffer.lat) / treffer.count;
    treffer.lon += (vehicle.lon - treffer.lon) / treffer.count;
    treffer.vehicle = null;
    treffer.key = `c:${treffer.members.map((entry) => entry.id).sort().join("|")}`;
  }
  return clusters;
}
