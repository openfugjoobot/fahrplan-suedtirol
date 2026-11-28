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
    if (!map) return;

    /*
      Steige ab z15 zeichnen (dieselbe Stufe, auf die der Fokus die
      Haltestelle zieht); darunter waeren es Kugeln ohne Bedeutung. Der Layer
      hat `minzoom: 15`, die Daten werden trotzdem gesetzt — so ist beim
      Hineinzoomen sofort alles da, ohne Nachladen.
    */
    let cancelled = false;
    /** Verhindert denselben Abruf bei mehreren `idle`-Ereignissen. */
    let geladenFuer: string | null = null;

    const apply = () => {
      if (cancelled) return;
      /*
        Beim Erstaufbau und direkt nach `setStyle` gibt es die Quelle noch
        nicht (sie kommt aus `addLayers`). Frueher brach der Effekt hier ab
        und wurde nie wiederholt — ein Deep-Link auf eine Haltestelle lud
        deshalb keine Steige (gemessen 28.11.).
      */
      if (!map.getSource(SOURCE_PLATFORMS)) return;

      const target = platformStop;
      if (!target) {
        writePlatforms(map, { type: "FeatureCollection", features: [] });
        return;
      }
      if (geladenFuer === target.id) return;
      geladenFuer = target.id;

      void (async () => {
        const platforms = await loadPlatforms(target.id, options.lang).catch(() => []);
        if (cancelled) return;
        writePlatforms(map, platformsToGeoJson(target, platforms));
      })();
    };

    const onStyle = () => {
      // `setStyle` leert die Quelle: derselbe Halt muss neu geschrieben werden.
      geladenFuer = null;
      apply();
    };

    apply();
    map.on("style.load", onStyle);
    map.on("load", apply);
    map.on("idle", apply);

    return () => {
      cancelled = true;
      map.off("style.load", onStyle);
      map.off("load", apply);
      map.off("idle", apply);
    };
  }, [map, platformStop, options.lang]);
}
