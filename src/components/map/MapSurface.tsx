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

/**
 * Rueckfall auf Leaflet — nur noch als Sicherheitsnetz.
 *
 * `MapViewLibre` deckt inzwischen alle Props ab: Popup, Steige,
 * Abfahrts-Hervorhebung, Etappen-Fokus, Insets und Fahrspur. Die Liste ist
 * deshalb leer. Sie bleibt als Mechanismus stehen, weil eine kuenftige Prop,
 * die MapLibre nicht kennt, sonst still wirkungslos bliebe — hier faellt sie
 * sichtbar auf Leaflet zurueck und meldet den Grund auf der Konsole.
 */
const LIBRE_UNSUPPORTED = [] as const satisfies ReadonlyArray<keyof MapEngineProps>;

/**
 * Sprachkuerzel fuer Kartenbeschriftung und Haltestellennamen.
 *
 * Nicht aus `props.lang` (die App reicht es nicht immer durch), sondern aus
 * der URL: in der App steht die Locale vorn (`/de`, `/it`, `/en`). Die
 * Vorschau nutzt `?lang=`, daher beides.
 */
function mapLangFromLocation(): "de" | "it" | "en" {
  const fromQuery = new URLSearchParams(window.location.search).get("lang");
  if (fromQuery === "de" || fromQuery === "it" || fromQuery === "en") return fromQuery;
  const first = window.location.pathname.split("/")[1];
  return first === "it" || first === "en" ? first : "de";
}

export function MapSurface(props: MapEngineProps) {
  /*
    Der Aufrufer setzt fast alle dieser Props immer — `bottomInset={undefined}`
    auf Desktop, `leftInset={0}`, `focusPoint={null}`, `focusToken` als
    Standort. Ein „gesetzt“-Test greift deshalb nie (gemessen 04:56: die
    gebaute App mit Flag zeigte weiter Leaflet). Es zaehlt nur ein echter
    Wert: Inset > 0, Punkt vorhanden, ID vorhanden.
  */
  const aktiv = (key: (typeof LIBRE_UNSUPPORTED)[number]): boolean => {
    const v = props[key] as unknown;
    if (v === undefined || v === null || v === false || v === 0 || v === "") return false;
    if (Array.isArray(v)) return v.length > 0;
    return true;
  };
  const fehlt = LIBRE_UNSUPPORTED.some(aktiv);
  // Diagnose: welcher Fall genau auf Leaflet zurueckfaellt (Debug-Konsole).
  if (typeof window !== "undefined" && MAP_ENGINE === "maplibre" && fehlt) {
    console.warn(
      "[map] Leaflet statt MapLibre, offen:",
      LIBRE_UNSUPPORTED.filter(aktiv).join(", "),
    );
  }
  if (MAP_ENGINE === "maplibre" && !fehlt) {
    /*
      Nur die Props durchreichen, die MapLibre schon versteht. Alles andere
      (Popups, Steige, Fokus, Fahrspur) ist in der neuen Komponente noch nicht
      umgesetzt — durchreichen waere eine falsche Zusage.
    */
    const vollstaendig: MapViewLibreProps = {
      activeStops: props.activeStops,
      activeIds: props.activeIds,
      connection: props.connection,
      layer: props.layer,
      onMapClick: props.onMapClick,
      onStopClick: props.onStopClick,
      onSetStop: props.onSetStop,
      userLocation: props.userLocation,
      focusPoint: props.focusPoint,
      focusZoom: props.focusZoom,
      focusToken: props.focusToken,
      onFocusDone: props.onFocusDone,
      leftInset: props.leftInset,
      platformStop: props.platformStop,
      tripStopId: props.tripStopId,
      focusedLegIndex: props.focusedLegIndex,
      tripRun: props.tripRun,
      bottomInset: props.bottomInset,
      topInset: props.topInset,
      /*
        Erst beim Rendern lesen: `window` gibt es im Server-Render nicht. Die
        App reicht seit 05:52 `lang` selbst durch; der Pfad ist nur der
        Rueckfall fuer Stellen, die es nicht setzen.
      */
      lang: props.lang ?? (typeof window === "undefined" ? "de" : mapLangFromLocation()),
      className: props.className,
    };
    return <MapViewLibre {...vollstaendig} />;
  }
  return <MapView {...props} />;
}
