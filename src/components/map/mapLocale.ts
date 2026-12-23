import type { TFunction } from "@/i18n/provider";

/**
 * Beschriftung der nativen Kartenbedienung.
 *
 * MapLibre liest seine Uebersetzungstabelle (`MapOptions.locale`) genau einmal
 * im Konstruktor der Karte; die Controls fragen sie danach ueber
 * `map._getUIString` ab. Ein spaeteres Setzen von `title`/`aria-label` am Knopf
 * waere deshalb unzuverlaessig: `GeolocateControl` beschriftet seinen Knopf
 * erst, wenn die Unterstuetzungspruefung des Browsers zurueckkommt (asynchron),
 * und ueberschreibt alles, was vorher daran stand.
 *
 * Darum hier die Tabelle statt Handarbeit am DOM. Fehlende Schluessel fallen
 * auf MapLibres englische Vorgaben zurueck — die betrifft nur, was wir nicht
 * uebersetzen (`Map.Title` am aria-hidden Canvas, „Location not available" beim
 * gesperrten Standort-Knopf).
 */
export function mapUiLocale(t: TFunction): Record<string, string> {
  return {
    "NavigationControl.ZoomIn": t("map.zoomIn"),
    "NavigationControl.ZoomOut": t("map.zoomOut"),
    "NavigationControl.ResetBearing": t("map.north"),
    "GeolocateControl.FindMyLocation": t("map.locate"),
  };
}
