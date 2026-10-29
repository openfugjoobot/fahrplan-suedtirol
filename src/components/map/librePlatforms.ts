import { platformKind, platformLabel, type Platform } from "@/domain/stop";
import { parseCoords } from "@/lib/coords";
import type { MapStop } from "./toMapStops";

/**
 * Steige einer Haltestelle als GeoJSON.
 *
 * Die Leaflet-Variante zeichnet je Steig eine gestrichelte Linie plus ein
 * `divIcon` mit Kugel und Kuerzel. MapLibre kennt keine Marken: Linie und
 * Kugel werden deshalb zwei Layer, die aus DERSELBEN Quelle lesen — eine
 * Linie je Steig und ein Punkt am Steig. Das haelt die Zahl der Layer klein
 * und die Kugeln in einer Ebene.
 *
 * Kuerzel („C", „1") werden NICHT als Text gezeichnet: bei z16 stehen die
 * Steige dicht, und ein Symbol-Layer mit Kollisionspruefung wuerde die Haelfte
 * verschlucken. Der Name bleibt in `properties.label` fuer Popups.
 */

/** Steige laden — derselbe Endpunkt wie in der Leaflet-Variante. */
export async function loadPlatforms(
  stopId: string,
  locale: string,
): Promise<Platform[]> {
  const response = await fetch(
    `/api/stops/${encodeURIComponent(stopId)}/platforms?locale=${encodeURIComponent(locale)}`,
  );
  if (!response.ok) return [];
  const body = (await response.json()) as { platforms?: Platform[] };
  return body.platforms ?? [];
}

/** Farbe je Steig-Gattung — als String, weil MapLibre kein `var()` kennt. */
export function platformGeoKind(area: string | null | undefined): string {
  return platformKind(area);
}

export function platformsToGeoJson(stop: MapStop, platforms: Platform[]) {
  const features: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();

  for (const platform of platforms) {
    const coords = parseCoords(platform.coords);
    if (!coords) continue;

    /*
      Dieselbe Stelle nicht zweimal malen: EFA liefert gelegentlich zwei
      Steige mit identischer Koordinate (einer ohne Namen).
    */
    const key = `${coords.lat.toFixed(6)},${coords.lon.toFixed(6)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const label = platformLabel(platform.name);
    const kind = platformKind(platform.area);

    // Linie von der Haltestelle zum Steig.
    features.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [stop.lon, stop.lat],
          [coords.lon, coords.lat],
        ],
      },
      properties: { role: "link" },
    });

    // Punkt am Steig.
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [coords.lon, coords.lat] },
      properties: {
        role: "pin",
        kind,
        label: label ?? "",
        // Mit Namen ist die Kugel groesser — dieselbe Regel wie in Leaflet
        // (18 px mit Kuerzel, 8 px ohne).
        named: label !== null,
      },
    });
  }

  return { type: "FeatureCollection" as const, features };
}
