import { useEffect, useRef } from "react";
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
 *
 * Wichtig: NICHT bei jedem `idle` neu schreiben. Das stand hier kurz drin und
 * erzeugte eine Endlosschleife — `writePlatforms` loest ein Neuzeichnen aus,
 * das wiederum `idle` feuert, und die Karte flackerte (gemessen 28.11.:
 * 34× in 6 s). Geschrieben wird nur, wenn sich die Haltestelle aendert, plus
 * einmal nach einem Stilwechsel (der die Quelle leert).
 */
export function useMapPlatforms(
  map: ml.Map | null,
  platformStop: MapStop | null,
  options: UseMapPlatformsOptions,
): void {
  /*
    Der Stop in einer Ref: das Objekt ist bei jedem Render der App neu
    (`toMapStop(...)`), ein Effekt-Dependency darauf liefe staendig. Gehandelt
    wird nur bei wechselnder ID — und die ist genau das, was sich aendert.
  */
  const stopRef = useRef(platformStop);
  stopRef.current = platformStop;
  const langRef = useRef(options.lang);
  langRef.current = options.lang;
  const stopId = platformStop?.id ?? null;

  useEffect(() => {
    if (!map) return;

    let cancelled = false;
    /** ID der zuletzt geschriebenen Haltestelle; "" = bewusst leer. */
    let geschrieben: string | null = null;

    const apply = () => {
      if (cancelled) return;
      /*
        Beim Erstaufbau und direkt nach `setStyle` gibt es die Quelle noch
        nicht (sie kommt aus `addLayers`). Ein Deep-Link auf eine Haltestelle
        lud deshalb keine Steige — deshalb warten `load`/`style.load` unten
        auf diesen Moment (gemessen 28.11.).
      */
      if (!map.getSource(SOURCE_PLATFORMS)) return;

      const target = stopRef.current;
      const key = target?.id ?? "";
      // Schon geschrieben: kein zweiter Schreibvorgang, kein Neuzeichnen.
      if (geschrieben === key) return;
      geschrieben = key;

      if (!target) {
        writePlatforms(map, { type: "FeatureCollection", features: [] });
        return;
      }

      /*
        Steige ab z15 zeichnen (dieselbe Stufe, auf die der Fokus die
        Haltestelle zieht). Der Layer hat `minzoom: 15`; die Daten werden
        trotzdem gesetzt — so ist beim Hineinzoomen sofort alles da.
      */
      void (async () => {
        const platforms = await loadPlatforms(target.id, langRef.current).catch(() => []);
        if (cancelled) return;
        writePlatforms(map, platformsToGeoJson(target, platforms));
      })();
    };

    /** Stilwechsel: die Quelle ist neu und leer, derselbe Halt muss rein. */
    const onStyle = () => {
      geschrieben = null;
      apply();
    };

    apply();
    map.on("style.load", onStyle);
    map.on("load", onStyle);

    return () => {
      cancelled = true;
      map.off("style.load", onStyle);
      map.off("load", onStyle);
    };
  }, [map, stopId, options.lang]);
}
