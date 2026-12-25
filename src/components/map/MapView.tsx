/**
 * Karte der App. MapLibre ist die einzige Engine.
 * Diese Datei bleibt als stabiler Import-Pfad
 * (`@/components/map/MapView`), damit Aufrufer die Engine nicht kennen muessen.
 */
export { MapView } from "./MapView.maplibre";
export type { MapViewProps } from "./MapView.maplibre";
