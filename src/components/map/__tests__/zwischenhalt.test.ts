import { describe, expect, test } from "vitest";
import { STOPS_ZOOM, ZWISCHENHALTE_ZOOM, zwischenhaltStil } from "../mapLayer";

describe("zwischenhaltStil", () => {
  test("nutzt EINE Optik fuer beide Ansichten — nur die Farbe sagt den Zustand", () => {
    /*
      Abfahrten (Fahrzeugverlauf) und Trip-Request (Verbindung) zeigen dieselben
      Halte. Vorher setzte jede Ansicht Groesse und Rand selbst — dieselbe
      Sache sah je nach Ansicht anders aus.
    */
    const gefahren = zwischenhaltStil("gefahren");
    const kommend = zwischenhaltStil("kommend");
    expect(gefahren.radius).toBe(kommend.radius);
    expect(gefahren.weight).toBe(kommend.weight);
    expect(kommend).toMatchObject({ radius: 4, weight: 1, fillOpacity: 1, interactive: false });
    expect(gefahren.interactive).toBe(false);
  });
});

describe("ZWISCHENHALTE_ZOOM", () => {
  test("liegt ueber der Haltestellen-Schwelle — Halte erst beim Reinzoomen", () => {
    // Weit herausgezoomt liegen Dutzende Punkte auf der Linie und machen die
    // Route unleserlich; die Linie selbst sagt dort schon alles.
    expect(ZWISCHENHALTE_ZOOM).toBeGreaterThan(STOPS_ZOOM);
  });
});
