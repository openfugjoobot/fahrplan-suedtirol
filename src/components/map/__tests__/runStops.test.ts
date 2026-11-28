import { describe, expect, test } from "vitest";
import { runStopFeatures } from "../runStops";

/**
 * Halte einer laufenden Fahrt (Abfahrtsmodus).
 *
 * Anlass (29.10., gemessen an der echten EFA-Antwort): `legs[].stopSeq[]` traegt
 * `ref.coords` fuer JEDEN Halt — die Notiz „die Daten fehlen" war falsch. Sie
 * fehlten nur in `intermediateStops` des App-Mappers, und `stopFeaturesOf`
 * liest genau dort. Fuer die Verbindung bleibt es deshalb bei Start/Ziel/
 * Umstieg; fuer die laufende Fahrt gibt es die vollstaendige Sequenz.
 */
describe("runStopFeatures", () => {
  const stops = [
    { id: "1", name: "Bozen, Waltherplatz", coords: "11.3542,46.4978" },
    { id: "2", name: "Bozen, Bahnhof", coords: "11.3600,46.5000" },
    { id: "3", name: "Meran, Bahnhof", coords: "11.1600,46.6700" },
  ];

  test("macht aus der ganzen Fahrt Punkte mit Rolle", () => {
    const features = runStopFeatures(stops, "2");
    expect(features).toHaveLength(3);
    expect(features.map((f) => f.properties.role)).toEqual(["start", "ours", "end"]);
    expect(features[1].geometry.coordinates).toEqual([11.36, 46.5]);
  });

  test("laesst Halte ohne Koordinaten weg, statt zu raten", () => {
    const features = runStopFeatures(
      [stops[0], { id: "x", name: "ohne Ort", coords: undefined }, stops[2]],
      null,
    );
    expect(features).toHaveLength(2);
    expect(features.map((f) => f.properties.role)).toEqual(["start", "end"]);
  });

  test("findet unsere Haltestelle auch ohne ID ueber die Position", () => {
    // Die Abfahrtsliste liefert teils keine ID mit; dann bleibt die Position.
    const ohneId = stops.map(({ id, ...rest }) => {
      void id; // absichtlich entfernen: der Fall „keine ID" wird geprüft
      return rest;
    });
    const features = runStopFeatures(ohneId, null, "11.36,46.5");
    expect(features[1].properties.role).toBe("ours");
  });

  test("unbekannter Halt markiert nichts — die Halte bleiben neutral", () => {
    // Lieber kein Ring als ein Ring an der falschen Stelle: Start und Ziel
    // bleiben erkennbar, die uebrigen Punkte sind Zwischenhalte.
    const features = runStopFeatures(stops, "gibtesnicht");
    expect(features.map((f) => f.properties.role)).toEqual(["start", "stop", "end"]);
  });
});
