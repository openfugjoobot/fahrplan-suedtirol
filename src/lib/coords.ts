/**
 * EFA-Koordinaten `"lon,lat"` als Zahlen — Pfad für die Aufrufer in Karte,
 * Deep-Links und API-Routen.
 *
 * Die Rechnung steht in `domain/geo.ts`: der Fahrtbegleiter braucht sie, und
 * `domain` darf nichts aus `lib` importieren. Hier steht nur die
 * Weiterleitung, damit die Importe `@/lib/coords` bleiben können.
 *
 * Das frühere `distanceMeters` an dieser Stelle war eine vierte
 * Entfernungsrechnung — und wurde von niemandem benutzt.
 */
export { metersBetween, parseCoords } from "@/domain/geo";
