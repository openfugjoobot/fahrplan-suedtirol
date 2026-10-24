import { describe, expect, it } from "vitest";
import { priorityEdge, topicIcon } from "../MessageList";

/**
 * Die Zuordnung gegen die Titel, die am 2026-10-24 in EFA standen und ohne
 * Muster blieben (12 von 46 Meldungen) — plus die Fälle, die vorher schon
 * griffen. Der Test hält fest, dass keine Meldung mehr als nackte Kugel endet.
 */
describe("topicIcon", () => {
  const faelle: Array<[string, string]> = [
    ["Fahrplanänderung", "clock"],
    ["Aktualisierte Fahrplaninformationen", "clock"],
    ["Streckenänderung / Geänderter Fahrplan wegen Arbeiten", "construction"],
    ["Mögliche Verspätung wegen Straßenarbeiten", "construction"],
    ["Verspätungen wegen Arbeiten", "construction"],
    ["Wolkenstein: Haltestelle verlegt", "map-pin"],
    ["Haltestellenverschiebung", "map-pin"],
    ["Meran: Endgültige Verlegung der Haltestelle", "map-pin"],
    ["Auer: Haltestelle wegen Arbeiten verschoben", "construction"],
    // EFA schreibt „Haltenstelle" — das Muster muss den Tippfehler mitnehmen.
    ["Welsberg: Haltenstelle nicht bedient", "map-pin"],
    ["Austausch der Aufzüge", "arrow-down-up"],
    ["südtirolmobil Pass: Online-Entwertung notwendig", "info"],
    // Diese griffen schon vorher:
    ["Mals: Haltestellen wegen Bauarbeiten nicht bedient", "construction"],
    ["Aufzug am Bahnhof außer Betrieb", "arrow-down-up"],
    // „Verspätung" steht vor „Schnee" in der Reihenfolge: die Verspätung ist die
    // Nachricht, das Wetter nur ihr Grund.
    ["Verspätung wegen Schneefall", "timer"],
    ["Veranstaltung: Umleitung am Wochenende", "construction"],
  ];

  for (const [subject, expected] of faelle) {
    it(`„${subject}" → ${expected}`, () => {
      expect(topicIcon({ subject, title: subject })).toBe(expected);
    });
  }

  it("gibt immer ein Symbol zurück — nie eine leere Kugel", () => {
    expect(topicIcon({ subject: "Sonstige Mitteilung", title: "" })).toBe("info");
  });
});

describe("priorityEdge", () => {
  it("markiert nur hohe Prioritäten am linken Rand", () => {
    expect(priorityEdge("high")).toBe("var(--delay)");
    expect(priorityEdge("veryHigh")).toBe("var(--delay)");
    expect(priorityEdge("normal")).toBe("transparent");
    expect(priorityEdge("low")).toBe("transparent");
    expect(priorityEdge("veryLow")).toBe("transparent");
  });
});
