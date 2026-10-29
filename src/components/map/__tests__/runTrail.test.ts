import { describe, expect, test } from "vitest";
import { parsePathToGeoJson } from "../styles/preview/route";
import { nearestPathIndex } from "../libreCamera";

/**
 * Teilung der Fahrspur am eigenen Halt.
 *
 * Am Beispiel der Linie 3 (Bozen Waltherplatz -> Kaiserau, gemessen 29.10.):
 * 18 Halte, 163 Spurpunkte. Der Ring an „Waltherplatz“ liegt auf Spurpunkt 0,
 * an „Siegplatz“ (Halt 3) auf einem Punkt weiter draussen. Ohne Teilung ist
 * die Spur eine Linie ohne Aussage darueber, was gefahren ist.
 */
const stops = [
  { id: "a", name: "Bozen, Waltherplatz", coords: "11.354009,46.497880" },
  { id: "b", name: "Bozen, Dominikanerplatz", coords: "11.351284,46.497837" },
  { id: "c", name: "Bozen, Siegesplatz", coords: "11.344222,46.500304" },
];

describe("Fahrspur teilen", () => {
  test("findet den Spurpunkt an unserer Haltestelle", () => {
    const path = stops.map((s) => s.coords).join(" ");
    const line = parsePathToGeoJson(path);
    const our = parsePathToGeoJson(stops[2].coords)[0];
    const index = nearestPathIndex(
      line.map(([lon, lat]) => [lat, lon] as [number, number]),
      { lat: our[1], lon: our[0] },
    );
    expect(index).toBe(2);
  });

  test("an der ersten Haltestelle bleibt die Spur ein Stueck", () => {
    // Schnitt bei 0 heisst: noch nichts gefahren — nicht in zwei Stuecke
    // teilen, sonst bliebe ein leerer Rest.
    const path = stops.map((s) => s.coords).join(" ");
    const line = parsePathToGeoJson(path);
    const our = parsePathToGeoJson(stops[0].coords)[0];
    const index = nearestPathIndex(
      line.map(([lon, lat]) => [lat, lon] as [number, number]),
      { lat: our[1], lon: our[0] },
    );
    expect(index).toBe(0);
  });

  test("die GeoJSON-Reihenfolge ist lon,lat — nicht lat,lon", () => {
    // Genau hier lag 05:55 ein Fehler: [lat,lon] an GeoJSON gibt eine Linie
    // irgendwo im Indischen Ozean. Der Test haelt die Reihenfolge fest.
    const [lon, lat] = parsePathToGeoJson("11.354009,46.497880")[0];
    expect(lon).toBeCloseTo(11.354, 3);
    expect(lat).toBeCloseTo(46.498, 3);
  });
});
