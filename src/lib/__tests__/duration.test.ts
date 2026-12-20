import { describe, expect, it } from "vitest";
import { connectionMinutes, durationParts, formatDuration } from "../duration";

describe("formatDuration", () => {
  it("zeigt ab einer Stunde die kompakte Uhrform", () => {
    expect(formatDuration("01:41")).toBe("1:41 h");
    expect(formatDuration(101)).toBe("1:41 h");
    expect(formatDuration(60)).toBe("1:00 h");
  });

  it("zeigt darunter Minuten", () => {
    expect(formatDuration("00:38")).toBe("38 min");
    expect(formatDuration(38)).toBe("38 min");
  });

  it("gibt unbekannte Eingaben unverändert zurück", () => {
    expect(formatDuration("keine Uhr")).toBe("keine Uhr");
  });
});

describe("durationParts", () => {
  it("zerlegt Uhr und Minutenzahl gleich", () => {
    expect(durationParts("01:41")).toEqual({ hours: 1, minutes: 41 });
    expect(durationParts(101)).toEqual({ hours: 1, minutes: 41 });
    expect(durationParts(38)).toEqual({ hours: 0, minutes: 38 });
  });

  it("gibt null für ungültige Eingaben", () => {
    expect(durationParts("abc")).toBeNull();
    expect(durationParts(-1)).toBeNull();
    expect(durationParts(Number.NaN)).toBeNull();
  });
});

describe("connectionMinutes", () => {
  it("summiert die Etappen", () => {
    expect(connectionMinutes([{ durationMin: 5 }, { durationMin: 36 }])).toBe(41);
  });
});
