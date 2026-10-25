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
    ["stopBlocking", "traffic-cone"],
    ["lineBlocking", "construction"],
    ["stopInfo", "traffic-cone"],
    ["lineInfo", "construction"],
    ["banner", "megaphone"],
  ];

  for (const [type, expected] of faelle) {
    it(`„${type}" → ${expected}`, () => {
      expect(messageIcon(type)).toBe(expected);
    });
  }

  it("versteht die Blocknamen derselben Einordnung (Plural)", () => {
    expect(messageIcon("stopInfos")).toBe("traffic-cone");
    expect(messageIcon("lineInfos")).toBe("construction");
    expect(messageIcon("tripInfos")).toBe("construction");
  });

  it("zeigt bei unbekanntem oder fehlendem Typ das Warn-Dreieck", () => {
    expect(messageIcon(undefined)).toBe("triangle-alert");
    expect(messageIcon(null)).toBe("triangle-alert");
    expect(messageIcon("")).toBe("triangle-alert");
    expect(messageIcon("irgendwas")).toBe("triangle-alert");
  });

  it("ist unabhängig vom Text — nur der Typ zählt", () => {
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
