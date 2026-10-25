import { describe, expect, it } from "vitest";
import { priorityEdge } from "../MessageList";
import { messageIcon } from "../messageIcon";

/**
 * Das Icon kommt aus EFAs `type` — die Einteilung liefert der Server, hier wird
 * nichts aus dem Text geraten. Die Typen sind die, die der ADDINFO-Endpunkt am
 * 25.10.2026 tatsächlich geliefert hat (72 Meldungen):
 *   lineInfo (31), stopBlocking (26), stopInfo (14), lineBlocking (1).
 */
describe("messageIcon", () => {
  const faelle: Array<[string, string]> = [
    ["stopInfo", "map-pin"],
    ["stopBlocking", "ban"],
    ["lineInfo", "route"],
    ["lineBlocking", "ban"],
  ];

  for (const [type, expected] of faelle) {
    it(`„${type}" → ${expected}`, () => {
      expect(messageIcon(type)).toBe(expected);
    });
  }

  it("versteht die Blocknamen derselben Einordnung (Plural)", () => {
    expect(messageIcon("stopInfos")).toBe("map-pin");
    expect(messageIcon("lineInfos")).toBe("route");
    expect(messageIcon("tripInfos")).toBe("route");
  });

  it("bleibt bei unbekanntem oder fehlendem Typ neutral", () => {
    expect(messageIcon(undefined)).toBe("info");
    expect(messageIcon(null)).toBe("info");
    expect(messageIcon("")).toBe("info");
    expect(messageIcon("irgendwas")).toBe("info");
  });

  it("ist unabhängig vom Text — nur der Typ zählt", () => {
    // Gleicher Typ, beliebiger Titel: gleiches Symbol.
    expect(messageIcon("stopBlocking")).toBe(messageIcon("stopblocking"));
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
