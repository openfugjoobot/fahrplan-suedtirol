import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { STOPS_ZOOM, ZWISCHENHALTE_ZOOM, linienStile, zwischenhaltStil } from "../mapLayer";

describe("zwischenhaltStil", () => {
  test("sieht aus wie die Halte in den Details: kleiner Punkt, gedaempfter Rand", () => {
    /*
      Abfahrten (Fahrzeugverlauf) und Trip-Request (Verbindung) zeigen dieselben
      Halte, und sie sehen aus wie die aufgeklappten Halte der Detailansicht:
      kleiner Punkt, gedaempfter Rand, heller Kern.
    */
    const stil = zwischenhaltStil();
    expect(stil).toMatchObject({ radius: 3, weight: 2, fillOpacity: 1, interactive: false });
    // Nicht tippbar: die Punkte sollen Popover und Kartenklick nicht abfangen.
    expect(stil.interactive).toBe(false);
  });
});

describe("linienStile", () => {
  test("legt eine breitere Umrandung unter jede Linie", () => {
    const { umrandung, linie } = linienStile({ color: "#0D7AAC", weight: 5, opacity: 0.85 });
    expect(Number(umrandung.weight)).toBeGreaterThan(Number(linie.weight));
    expect(Number(umrandung.opacity)).toBeLessThan(1);
    expect(umrandung.interactive).toBe(false);
    expect(linie.color).toBe("#0D7AAC");
    /*
      Die Farbe der Umrandung steht als Token — der Design-Waechter verbietet
      Rohwerte in Komponenten, und so gilt dieselbe Farbe in beiden Themes.
    */
    const tokens = readFileSync(join(__dirname, "../../../styles/tokens.css"), "utf8");
    expect(tokens).toMatch(/--map-line-outline:\s*#FFFFFF/i);
  });

  test("uebernimmt das Strichmuster fuer die Umrandung", () => {
    // Sonst laege ein gestrichelter Fussweg auf einer durchgezogenen weissen Linie.
    const { umrandung, linie } = linienStile({ color: "#333", weight: 5, dashArray: "1 9" });
    expect(umrandung.dashArray).toBe("1 9");
    expect(linie.dashArray).toBe("1 9");
    // Ohne Strichmuster auch keine Umrandungsstriche.
    expect(linienStile({ color: "#333", weight: 5 }).umrandung.dashArray).toBeUndefined();
  });
});

describe("ZWISCHENHALTE_ZOOM", () => {
  test("liegt ueber der Haltestellen-Schwelle — Halte erst beim Reinzoomen", () => {
    // Weit herausgezoomt liegen Dutzende Punkte auf der Linie und machen die
    // Route unleserlich; die Linie selbst sagt dort schon alles.
    expect(ZWISCHENHALTE_ZOOM).toBeGreaterThan(STOPS_ZOOM);
  });
});
