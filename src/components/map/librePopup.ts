import type { MapLibreEvent, MapMouseEvent } from "maplibre-gl";
import { parseCoords } from "@/lib/coords";

/**
 * Popup-Inhalt: ein Haltestellen-Name, sonst nichts.
 *
 * Die Leaflet-Variante rendert hier einen React-Baum (`StopPopupCard`) mit
 * Abfahrten und Start/Ziel-Knoepfen in einem eigenen `createRoot`. Das laesst
 * sich hier nicht uebernehmen: MapLibre-Popups sind reine DOM-Container ohne
 * React-Kontext, und der Umweg ueber ein zweites Root haette denselben
 * Doppelrender-Fehler zurueckgebracht, den die Leaflet-Variante schon einmal
 * hatte.
 *
 * Deshalb bewusst schlank: Name und Ort. Was das Popup anklickbar macht
 * (`onStopClick`), laeuft weiter ueber den Klick auf den Punkt.
 */
export function popupHtml(name: string, place: string): string {
  const safe = (value: string) =>
    value.replace(/[&<>"']/g, (ch) =>
      ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;",
    );
  return `<div class="maplibre-stop-popup"><p class="maplibre-stop-popup__title">${safe(name)}</p>${
    place ? `<p class="maplibre-stop-popup__place">${safe(place)}</p>` : ""
  }</div>`;
}

/** Haltestelle unter dem Zeiger — nur Einzelpunkte, keine Cluster. */
export function stopAtPoint(
  features: Array<{ properties?: unknown }>,
): { id: string; name: string; place: string; lat: number; lon: number } | null {
  for (const feature of features) {
    const props = feature.properties as Record<string, unknown> | undefined;
    if (!props || typeof props.id !== "string") continue;
    const lat = Number(props.lat);
    const lon = Number(props.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    return {
      id: props.id,
      name: String(props.name ?? ""),
      place: String(props.place ?? ""),
      lat,
      lon,
    };
  }
  return null;
}

/** Klickpunkt als "lon,lat"-String, wie ihn die App sonst weiterreicht. */
export function pointOf(event: MapMouseEvent | MapLibreEvent<MouseEvent>): { lat: number; lon: number } {
  const e = event as MapMouseEvent;
  return { lat: e.lngLat.lat, lon: e.lngLat.lng };
}

/** "lon,lat" pruefen, ohne die Konvention an drei Stellen zu wiederholen. */
export function coordsOf(value: string | null | undefined) {
  return parseCoords(value);
}
