import { useEffect } from "react";
import * as ml from "maplibre-gl";

import { loadPlatforms, platformsToGeoJson } from "../librePlatforms";
import type { MapStop } from "../toMapStops";
import type { MapLang } from "../styles";
import { SOURCE_PLATFORMS, writePlatforms } from "./sources";

export interface UseMapPlatformsOptions {
  /** Sprache der Steig-Namen (EFA liefert uebersetzt). */
  lang: MapLang;
}

/**
 * Steige laden. Ziel ist der angetippte Punkt, sonst die Haltestelle des
 * Abfahrtsmodus — dieselbe Rangfolge wie in der Leaflet-Variante
 * (`popupStop ?? platformStop`), hier ueber `tripStopId` fuer den Punkt und
 * `platformStop` fuer die Haltestelle.
 */
export function useMapPlatforms(
  map: ml.Map | null,
  platformStop: MapStop | null,
  options: UseMapPlatformsOptions,
): void {
  useEffect(() => {
    if (!map || !map.getSource(SOURCE_PLATFORMS)) return;

    /*
      Steige ab z15 zeichnen (dieselbe Stufe, auf die der Fokus die
      Haltestelle zieht); darunter waeren es Kugeln ohne Bedeutung. Der Layer
      hat `minzoom: 15`, die Daten werden trotzdem gesetzt — so ist beim
      Hineinzoomen sofort alles da, ohne Nachladen.
    */
    const target = platformStop;
    if (!target) {
      writePlatforms(map, { type: "FeatureCollection", features: [] });
      return;
    }

    let cancelled = false;
    (async () => {
      const platforms = await loadPlatforms(target.id, options.lang).catch(() => []);
      if (cancelled) return;
      writePlatforms(map, platformsToGeoJson(target, platforms));
    })();

    return () => {
      cancelled = true;
    };
     
  }, [map, platformStop, options.lang]);
}
