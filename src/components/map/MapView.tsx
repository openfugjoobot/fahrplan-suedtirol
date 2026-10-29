/**
 * Karte der App. MapLibre ist die einzige Engine.
 *
 * Bis 2026-10-29 lagen hier zwei Fassungen (Leaflet und MapLibre), gewaehlt
 * ueber `NEXT_PUBLIC_MAP_ENGINE`. Beide waren gepflegt, und ein Fehler musste
 * immer zweimal gesucht werden — deshalb der Schnitt. Die Leaflet-Fassung ist
 * entfernt, ihre Datei heisst jetzt `MapView.leaflet.tsx` und ist tot; sie
 * bleibt nur als Referenz im Repo, bis die Optik vollstaendig abgeglichen ist.
 */
export { MapView } from "./MapView.maplibre";
export type { MapViewProps } from "./MapView.maplibre";
