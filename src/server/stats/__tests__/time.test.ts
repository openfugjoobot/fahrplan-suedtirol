import { describe, expect, it } from "vitest";
import {
  dayInRome,
  hourInRome,
  lastDays,
  parseDay,
  shortDayLabel,
  slotInRome,
  weekdayFromShort,
  weekdayIndex,
} from "../time";

describe("Statistik-Zeit", () => {
  it("nimmt den Tag in Europe/Rome, nicht in UTC", () => {
    // 23:30 UTC ist in Rom schon der nächste Tag (Dezember: UTC+1).
    expect(dayInRome(new Date("2026-12-24T23:30:00Z"))).toBe("2026-12-25");
    expect(dayInRome(new Date("2026-12-25T22:30:00Z"))).toBe("2026-12-25");
    expect(dayInRome(new Date("2026-12-25T23:30:00Z"))).toBe("2026-12-26");
  });

  it("liefert die Stunde nullgepolstert und ohne 24", () => {
    expect(hourInRome(new Date("2026-12-25T06:05:00Z"))).toBe("07");
    expect(hourInRome(new Date("2026-12-25T23:10:00Z"))).toBe("00");
  });

  it("baut den Wochentag×Stunde-Schlüssel", () => {
    // 25.12.2026 ist ein Freitag.
    expect(slotInRome(new Date("2026-12-25T06:05:00Z"))).toBe("Fr-07");
    expect(weekdayIndex("2026-12-25")).toBe(4);
    expect(weekdayFromShort("Fr")).toBe(4);
  });

  it("zählt die letzten Tage aufsteigend und inklusive Endtag", () => {
    expect(lastDays(3, "2026-01-01")).toEqual([
      "2025-12-30",
      "2025-12-31",
      "2026-01-01",
    ]);
    expect(lastDays(1, "2026-02-28")).toEqual(["2026-02-28"]);
  });

  it("begrenzt den Zeitraum und ignoriert kaputte Tage", () => {
    expect(lastDays(0, "2026-01-01")).toEqual(["2026-01-01"]);
    expect(lastDays(500, "2026-01-01")).toHaveLength(366);
    expect(lastDays(7, "kaputt")).toEqual([]);
  });

  it("prüft Kalendertage", () => {
    expect(parseDay("2026-02-30")).toBeNull();
    expect(parseDay("2026-2-3")).toBeNull();
    expect(parseDay("2026-02-28")).toEqual({ year: 2026, month: 2, day: 28 });
    expect(shortDayLabel("2026-12-05")).toBe("05.12.");
  });
});
