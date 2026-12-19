import { describe, expect, it } from "vitest";
import type { CompanionEvent, CompanionLeg, CompanionPlan } from "@/domain/companion";
import {
  BADGE_IDS,
  arrivalAllowsJourney,
  currentStreak,
  earnedBadges,
  emptyJourneyLog,
  journeyEntryFromPlan,
  journeyKindForLeg,
  longestStreak,
  recordJourney,
  removeJourneyEntry,
} from "@/domain/journeyLog";

const NOW = 1_700_000_000_000;

function leg(index: number, overrides: Partial<CompanionLeg> = {}): CompanionLeg {
  return {
    index,
    line: "201",
    direction: "Meran",
    product: "Bus",
    mot: "5",
    from: { id: "66000468", name: "Bozen, Bahnhof" },
    to: { id: "66000210", name: "Meran, Bahnhof" },
    ...overrides,
  };
}

function plan(legs: CompanionLeg[], id = "plan-1"): CompanionPlan {
  return {
    id,
    createdAt: NOW,
    origin: { id: "66000468", name: "Bozen, Bahnhof" },
    destination: { id: "66000210", name: "Meran, Bahnhof" },
    legs,
    leadMinutes: 5,
    alightStopsBefore: 2,
    noticeKeys: [],
  };
}

describe("journeyKindForLeg", () => {
  it("ordnet EFA-Codes den Fahrtenbuch-Gattungen zu", () => {
    expect(journeyKindForLeg(leg(0, { modeType: "6", mot: "5" }))).toBe("train");
    expect(journeyKindForLeg(leg(0, { modeType: "3", mot: "5" }))).toBe("bus");
    expect(journeyKindForLeg(leg(0, { modeType: "8" }))).toBe("cableway");
    // EFA-Liniencode 17 ist der Ersatzbus und zaehlt bei uns als Bus.
    expect(journeyKindForLeg(leg(0, { code: "17", modeType: "3" }))).toBe("bus");
    expect(journeyKindForLeg(leg(0, { walk: true }))).toBe("walk");
    expect(journeyKindForLeg(leg(0, { modeType: "99" }))).toBe("walk");
  });
});

describe("journeyEntryFromPlan", () => {
  it("uebernimmt Start, Ziel und Linien aus dem EFA-Plan", () => {
    const entry = journeyEntryFromPlan(
      plan([
        leg(0, { line: "201", modeType: "3" }),
        leg(1, { line: "202", modeType: "6" }),
      ]),
      { completedAt: NOW, day: "2026-12-19" },
    );
    expect(entry).toMatchObject({
      id: "plan-1",
      day: "2026-12-19",
      origin: "Bozen, Bahnhof",
      destination: "Meran, Bahnhof",
      lines: ["201", "202"],
      kinds: ["bus", "train"],
      rides: 2,
    });
  });

  it("zaehlt Fusswege nicht als Fahretappe", () => {
    const entry = journeyEntryFromPlan(
      plan([
        leg(0, { line: "", walk: true }),
        leg(1, { line: "201", modeType: "3" }),
      ]),
      { completedAt: NOW, day: "2026-12-19" },
    );
    expect(entry.lines).toEqual(["201"]);
    expect(entry.kinds).toEqual(["bus"]);
    expect(entry.rides).toBe(1);
  });
});

describe("recordJourney", () => {
  const entry = journeyEntryFromPlan(plan([leg(0, { modeType: "3" })]), {
    completedAt: NOW,
    day: "2026-12-19",
  });

  it("legt die erste Fahrt an und schaltet Erste Fahrt + Bus frei", () => {
    const result = recordJourney(emptyJourneyLog(), entry);
    expect(result.log.totalTrips).toBe(1);
    expect(result.log.entries).toHaveLength(1);
    expect(result.log.badges).toEqual(["first", "bus"]);
    expect(result.unlocked).toEqual(["first", "bus"]);
    expect(result.log.lastUnlocked).toEqual({ planId: "plan-1", badges: ["first", "bus"] });
  });

  it("traegt dieselbe Fahrt kein zweites Mal ein", () => {
    const first = recordJourney(emptyJourneyLog(), entry);
    const second = recordJourney(first.log, entry);
    expect(second.log).toBe(first.log);
    expect(second.unlocked).toEqual([]);
    expect(second.log.totalTrips).toBe(1);
  });

  it("feiert Meilensteine genau beim Erreichen", () => {
    let log = emptyJourneyLog();
    for (let index = 1; index <= 5; index += 1) {
      const result = recordJourney(
        log,
        { ...entry, id: `plan-${index}`, day: `2026-12-${String(10 + index).padStart(2, "0")}` },
      );
      if (index === 5) expect(result.unlocked).toEqual(["five"]);
      log = result.log;
    }
    expect(log.totalTrips).toBe(5);
    expect(log.badges).toContain("first");
    expect(log.badges).toContain("five");
    expect(log.badges).not.toContain("ten");
  });

  it("schaltet Umstieg, Verkehrsmittel, Fuenf Linien und Serie frei", () => {
    let log = emptyJourneyLog();

    const transfer = recordJourney(
      log,
      journeyEntryFromPlan(
        plan(
          [
            leg(0, { line: "201", modeType: "3" }),
            leg(1, { line: "202", modeType: "6" }),
          ],
          "plan-transfer",
        ),
        { completedAt: NOW, day: "2026-12-17" },
      ),
    );
    expect(transfer.unlocked).toEqual(["first", "transfer", "train", "bus"]);
    log = transfer.log;

    const cable = recordJourney(
      log,
      journeyEntryFromPlan(plan([leg(0, { line: "R1", modeType: "8" })], "plan-cable"), {
        completedAt: NOW,
        day: "2026-12-18",
      }),
    );
    expect(cable.unlocked).toEqual(["cableway"]);
    log = cable.log;

    const day3 = recordJourney(
      log,
      journeyEntryFromPlan(
        plan(
          [
            leg(0, { line: "301", modeType: "3" }),
            leg(1, { line: "302", modeType: "3" }),
            leg(2, { line: "303", modeType: "3" }),
          ],
          "plan-day3",
        ),
        { completedAt: NOW, day: "2026-12-19" },
      ),
    );
    // 201, 202, R1, 301, 302, 303: fuenf Linien und drei Tage in Folge.
    expect(day3.unlocked).toEqual(["explorer", "streak3"]);
    expect(day3.log.lines).toHaveLength(6);
  });

  it("entfernt einen Eintrag und berechnet die Bilanz neu", () => {
    const first = recordJourney(
      emptyJourneyLog(),
      journeyEntryFromPlan(plan([leg(0, { line: "120", modeType: "3" })], "plan-a"), {
        completedAt: NOW,
        day: "2026-12-19",
      }),
    ).log;
    const both = recordJourney(
      first,
      journeyEntryFromPlan(
        plan([leg(0, { line: "122", modeType: "3" }), leg(1, { line: "130", modeType: "3" })], "plan-b"),
        { completedAt: NOW + 60_000, day: "2026-12-19" },
      ),
    ).log;
    expect(both.totalTrips).toBe(2);
    expect(both.hasTransfer).toBe(true);

    const cleaned = removeJourneyEntry(both, "plan-b");
    expect(cleaned.totalTrips).toBe(1);
    expect(cleaned.entries.map((entry) => entry.id)).toEqual(["plan-a"]);
    expect(cleaned.lines).toEqual(["120"]);
    expect(cleaned.hasTransfer).toBe(false);
    expect(cleaned.badges).not.toContain("transfer");
  });

  it("behaelt Summen, wenn der Eintrags-Puffer voll ist", () => {
    let log = emptyJourneyLog();
    for (let index = 0; index < 35; index += 1) {
      log = recordJourney(log, {
        ...entry,
        id: `plan-${index}`,
        day: `2026-11-${String((index % 28) + 1).padStart(2, "0")}`,
      }).log;
    }
    expect(log.totalTrips).toBe(35);
    expect(log.entries).toHaveLength(30);
    expect(log.entries[0].id).toBe("plan-34");
  });
});

describe("Serien", () => {
  it("zaehlt Tage in Folge ohne Dubletten und mit Luecken", () => {
    expect(longestStreak(["2026-12-17", "2026-12-18", "2026-12-19"])).toBe(3);
    expect(longestStreak(["2026-12-19", "2026-12-17", "2026-12-18", "2026-12-18"])).toBe(3);
    expect(longestStreak(["2026-12-15", "2026-12-16", "2026-12-19"])).toBe(2);
    expect(longestStreak([])).toBe(0);
  });

  it("fuehrt eine laufende Serie bis heute oder gestern fort", () => {
    const days = ["2026-12-18", "2026-12-19"];
    expect(currentStreak(days, "2026-12-19")).toBe(2);
    // Heute noch keine Fahrt: die Serie ab gestern bleibt stehen.
    expect(currentStreak(["2026-12-17", "2026-12-18"], "2026-12-19")).toBe(2);
    // Zwei Tage Pause: gerissen.
    expect(currentStreak(["2026-12-16", "2026-12-17"], "2026-12-19")).toBe(0);
  });

  it("erkennt die Abzeichen aus einer Bilanz deterministisch", () => {
    const badges = earnedBadges({
      totalTrips: 10,
      lines: ["1", "2", "3", "4", "5"],
      kinds: ["train", "bus", "cableway"],
      days: ["2026-12-17", "2026-12-18", "2026-12-19"],
      hasTransfer: true,
    });
    expect(badges).toEqual([...BADGE_IDS]);
  });
});

describe("arrivalAllowsJourney", () => {
  function arrived(data: CompanionEvent["data"]): CompanionEvent {
    return {
      key: "plan-1:0:arrived:destination",
      kind: "arrived",
      legIndex: 0,
      at: NOW,
      data,
    };
  }

  it("blockiert ohne GPS-Bestaetigung, wenn Position und Koordinaten vorlagen", () => {
    expect(
      arrivalAllowsJourney([arrived({ gps: 1, coords: 1, verified: 0 })]),
    ).toBe(false);
    expect(
      arrivalAllowsJourney([arrived({ gps: 1, coords: 1, verified: 1 })]),
    ).toBe(true);
  });

  it("laesst den Fallback ohne GPS oder ohne Zielkoordinaten zu", () => {
    expect(arrivalAllowsJourney([arrived({ gps: 0, coords: 1, verified: 0 })])).toBe(true);
    expect(arrivalAllowsJourney([arrived({ gps: 1, coords: 0, verified: 0 })])).toBe(true);
  });

  it("blockiert nicht, wenn kein Ankunftsereignis dabei ist", () => {
    expect(arrivalAllowsJourney([])).toBe(true);
  });
});
