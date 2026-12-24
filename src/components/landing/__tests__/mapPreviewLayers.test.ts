import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Wächter für die Landing-Karte.
 *
 * Sie soll die Karte der Auskunft zeigen, nicht eine zweite Bauweise davon:
 * Quellen, Layer, Reihenfolge und Datenwege kommen aus `MapView`. Wer hier
 * wieder eigene `map.addLayer`-Aufrufe oder eigene Demo-Ebenen einbaut, baut
 * genau die Doppelung zurück, die am 24.12. aufgefallen ist (eigene Linie
 * ohne Fussweg-Punktierung, alle Halte in Bus-Blau).
 */
describe("Landing-Karte", () => {
  const quelle = readFileSync(join(__dirname, "../MapPreview.tsx"), "utf8");

  it("zeichnet keine eigenen Kartenebenen", () => {
    expect(quelle).not.toMatch(/\baddLayer\(/);
    expect(quelle).not.toMatch(/landing-demo-/);
  });

  it("nutzt die Bausteine der App", () => {
    expect(quelle).toContain("addLayers(");
    expect(quelle).toContain("settleAppLayers(");
    expect(quelle).toContain("loadStopsInBounds(");
    expect(quelle).toContain("applyConnection(");
    expect(quelle).toContain("applyDim(");
  });
});
