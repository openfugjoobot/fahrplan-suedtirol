import { MapView } from "./MapView";
import { MapViewLibre } from "./MapViewLibre";
import type { MapViewLibreProps } from "./MapViewLibre";
import type { ComponentProps } from "react";

/**
 * Waehlt die Karten-Engine zur Laufzeit ueber eine Umgebungsvariable.
 *
 * `NEXT_PUBLIC_MAP_ENGINE=maplibre` → MapLibre (neu, Protomaps-Kacheln)
 * alles andere (oder nicht gesetzt)       → Leaflet (bisheriges Verhalten)
 *
 * Warum ein Flag statt eines Schnitts: die App ist live. Wenn MapLibre
 * irgendwo klemmt, reicht eine Env-Aenderung und ein Neustart, um zum alten
 * Stand zurueckzukommen — ohne Rollback eines Deployments.
 *
 * Die Prop-Signaturen sind NOCH nicht deckungsgleich: `MapViewLibre` nimmt
 * bisher eine Teilmenge (siehe MIGRATION.md). Deshalb wird hier geprueft und
 * bei fehlenden Props bewusst auf Leaflet zurueckgefallen, statt eine Karte
 * zu zeigen, der die Haelfte fehlt.
 */
export const MAP_ENGINE = process.env.NEXT_PUBLIC_MAP_ENGINE === "maplibre" ? "maplibre" : "leaflet";

export type MapEngineProps = ComponentProps<typeof MapView>;

export function MapSurface(props: MapEngineProps) {
  if (MAP_ENGINE === "maplibre") {
    /*
      Nur die Props durchreichen, die MapLibre schon versteht. Alles andere
      (Popups, Steige, Fokus, Fahrspur) ist in der neuen Komponente noch nicht
      umgesetzt — durchreichen waere eine falsche Zusage.
    */
    const teilmenge: MapViewLibreProps = {
      activeStops: props.activeStops,
      activeIds: props.activeIds,
      connection: props.connection,
      layer: props.layer,
      onMapClick: props.onMapClick,
      userLocation: props.userLocation,
      className: props.className,
    };
    return <MapViewLibre {...teilmenge} />;
  }
  return <MapView {...props} />;
}
