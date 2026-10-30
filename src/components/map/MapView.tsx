/**
 * Karte der App. MapLibre ist die einzige Engine.
 *
 * Bis 2026-10-29 lagen hier zwei Fassungen (Leaflet und MapLibre), gewaehlt
 * ueber eine Env-Variable. Beide waren gepflegt, und ein Fehler musste
 * immer zweimal gesucht werden — deshalb der Schnitt. Die Leaflet-Fassung ist
 * entfernt; diese Datei bleibt nur als stabiler Import-Pfad
 * (`@/components/map/MapView`), damit Aufrufer die Engine nicht kennen muessen.
 */
export { MapView } from "./MapView.maplibre";
export type { MapViewProps } from "./MapView.maplibre";
