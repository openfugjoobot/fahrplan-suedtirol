import { describe, expect, it } from "vitest";
import type { CompanionEvent, CompanionLeg, CompanionPlan } from "@/domain/companion";
import type { JourneyEntry } from "@/domain/journeyLog";
import {
  BADGE_IDS,
  arrivalAllowsJourney,
  badgeProgress,
  currentStreak,
  earnedBadges,
  emptyCounts,
  emptyJourneyLog,
  journeyEntryFromPlan,
  journeyKindForLeg,
  longestStreak,
  nextOverallLevel,
  nextTripLevel,
  overallLevel,
  overallLevelForPoints,
  overallPoints,
  badgeThreshold,
  recordJourney,
  removeJourneyEntry,
  tripLevel,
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
    expect(result.log.badges).toEqual(["trips", "weekend", "bus"]);
    expect(result.unlocked).toEqual(["trips", "weekend", "bus"]);
    expect(result.log.lastUnlocked).toEqual({
      planId: "plan-1",
      badges: ["trips", "weekend", "bus"],
    });
  });

  it("traegt dieselbe Fahrt kein zweites Mal ein", () => {
    const first = recordJourney(emptyJourneyLog(), entry);
    const second = recordJourney(first.log, entry);
    expect(second.log).toBe(first.log);
    expect(second.unlocked).toEqual([]);
    expect(second.log.totalTrips).toBe(1);
  });

  it("steigert das Fahrten-Level Stufe fuer Stufe und verdoppelt danach", () => {
    expect(tripLevel(0)).toBe(0);
    expect(tripLevel(1)).toBe(1);
    expect(tripLevel(4)).toBe(1);
    expect(tripLevel(5)).toBe(2);
    expect(tripLevel(10)).toBe(3);
    expect(tripLevel(25)).toBe(4);
    expect(tripLevel(50)).toBe(5);
    expect(tripLevel(99)).toBe(5);
    expect(tripLevel(100)).toBe(6);
    expect(tripLevel(200)).toBe(7);
    expect(tripLevel(400)).toBe(8);
    expect(nextTripLevel(1)).toBe(5);
    expect(nextTripLevel(25)).toBe(50);
    // Abzeichen sind unbegrenzt: nach 50 geht es 100, 200, 400 … weiter.
    expect(nextTripLevel(50)).toBe(100);
    expect(nextTripLevel(100)).toBe(200);
    expect(nextTripLevel(400)).toBe(800);

    let log = emptyJourneyLog();
    for (let index = 1; index <= 10; index += 1) {
      const result = recordJourney(
        log,
        { ...entry, id: `plan-${index}`, day: "2026-12-14" },
      );
      if (index === 1) expect(result.unlocked).toContain("trips");
      // Bei 5 und 10 steigt auch das Bus-Abzeichen (es zaehlt Fahrten) — hier
      // zaehlt nur, dass die Fahrten-Stufe weiterlaeuft.
      if (index === 5) expect(result.unlocked).toContain("trips");
      if (index === 10) expect(result.unlocked).toContain("trips");
      log = result.log;
    }
    expect(log.totalTrips).toBe(10);
    expect(tripLevel(log.totalTrips)).toBe(3);
    expect(log.badges).toContain("trips");
    expect(log.badges).not.toContain("first");
    expect(log.badges).not.toContain("five");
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
    expect(transfer.unlocked).toEqual(["trips", "transfer", "train", "bus"]);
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
    expect(day3.unlocked).toEqual(["lines", "streak", "weekend"]);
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
    expect(both.counts.transfer).toBe(1);
    expect(both.counts.bus).toBe(2);

    const cleaned = removeJourneyEntry(both, "plan-b");
    expect(cleaned.totalTrips).toBe(1);
    expect(cleaned.entries.map((entry) => entry.id)).toEqual(["plan-a"]);
    expect(cleaned.lines).toEqual(["120"]);
    expect(cleaned.counts.transfer).toBe(0);
    expect(cleaned.counts.bus).toBe(1);
    expect(cleaned.badges).not.toContain("transfer");
  });

  it("zaehlt Umstiege, Verkehrsmittel und Rueckfahrt-Paare mit", () => {
    // A → B, dann B → A am selben Tag: ein Paar, kein Umstieg, zwei Busse.
    const hin: JourneyEntry = {
      id: "plan-hin",
      completedAt: NOW,
      day: "2026-12-19",
      origin: "Bozen, Bahnhof",
      destination: "Meran, Bahnhof",
      lines: ["201"],
      kinds: ["bus"],
      rides: 1,
    };
    const zurueck: JourneyEntry = {
      ...hin,
      id: "plan-zurueck",
      completedAt: NOW + 60_000,
      origin: "Meran, Bahnhof",
      destination: "Bozen, Bahnhof",
    };

    const first = recordJourney(emptyJourneyLog(), hin);
    expect(first.log.counts).toMatchObject({ roundTrip: 0, bus: 1 });
    expect(first.unlocked).not.toContain("roundTrip");

    const second = recordJourney(first.log, zurueck);
    expect(second.log.counts).toMatchObject({ roundTrip: 1, bus: 2 });
    expect(second.unlocked).toEqual(["roundTrip"]);

    // Ruecknahme der Rueckfahrt loest das Paar wieder.
    const cleaned = removeJourneyEntry(second.log, "plan-zurueck");
    expect(cleaned.counts.roundTrip).toBe(0);
    expect(cleaned.counts.bus).toBe(1);
  });

  it("zaehlt nur Fahrten, die das Verkehrsmittel wirklich genutzt haben", () => {
    const busOnly = recordJourney(
      emptyJourneyLog(),
      journeyEntryFromPlan(plan([leg(0, { line: "201", modeType: "3" })], "plan-bus"), {
        completedAt: NOW,
        day: "2026-12-18",
      }),
    ).log;
    const all = recordJourney(
      busOnly,
      journeyEntryFromPlan(
        plan(
          [
            leg(0, { line: "R1", modeType: "6" }),
            leg(1, { line: "201", modeType: "3" }),
            leg(2, { line: "161", modeType: "8" }),
          ],
          "plan-alle",
        ),
        { completedAt: NOW + 60_000, day: "2026-12-19" },
      ),
    );
    expect(all.log.counts).toMatchObject({
      train: 1,
      bus: 2,
      cableway: 1,
      allModes: 1,
    });
    expect(all.unlocked).toEqual([
      "weekend",
      "transfer",
      "train",
      "cableway",
      "allModes",
    ]);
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
    expect(BADGE_IDS).toHaveLength(10);
    const counts = {
      ...emptyCounts(),
      transfer: 1,
      roundTrip: 1,
      train: 1,
      bus: 1,
      cableway: 1,
      allModes: 1,
    };
    const badges = earnedBadges({
      totalTrips: 10,
      lines: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
      days: [
        "2026-12-14",
        "2026-12-15",
        "2026-12-16",
        "2026-12-17",
        "2026-12-18",
        "2026-12-19",
        "2026-12-20",
      ],
      counts,
    });
    expect(badges).toEqual([...BADGE_IDS]);
    // Ein einzelner Mittwoch reicht nicht fuer das Wochenend-Abzeichen.
    expect(
      earnedBadges({
        totalTrips: 1,
        lines: [],
        days: ["2026-12-16"],
        counts: { ...emptyCounts(), bus: 1 },
      }),
    ).not.toContain("weekend");
  });

  it("nennt fuer jedes Abzeichen Ist-Wert und naechste Schwelle", () => {
    const log = {
      totalTrips: 6,
      lines: ["1", "2"],
      days: ["2026-12-19"],
      counts: { ...emptyCounts(), bus: 2 },
    };
    expect(badgeProgress("trips", log)).toEqual({ current: 6, target: 10 });
    expect(badgeProgress("lines", log)).toEqual({ current: 2, target: 5 });
    expect(badgeProgress("streak", log)).toEqual({ current: 1, target: 3 });
    expect(badgeProgress("weekend", log)).toEqual({ current: 1, target: 3 });
    // Auch die frueheren Ja/Nein-Abzeichen sind Zaehler: Stufe, Ziel, Balken.
    expect(badgeProgress("bus", log)).toEqual({ current: 2, target: 5 });
    expect(badgeProgress("roundTrip", log)).toEqual({ current: 0, target: 1 });
    // Kein Endpunkt: nach 50 verdoppelt sich das Ziel.
    expect(badgeProgress("trips", { ...log, totalTrips: 50 })).toEqual({
      current: 50,
      target: 100,
    });
    expect(badgeProgress("trips", { ...log, totalTrips: 400 })).toEqual({
      current: 400,
      target: 800,
    });
  });

  it("verdoppelt die Schwellen jenseits der festen Stufen", () => {
    expect(badgeThreshold("trips", 5)).toBe(50);
    expect(badgeThreshold("trips", 6)).toBe(100);
    expect(badgeThreshold("trips", 7)).toBe(200);
    expect(badgeThreshold("trips", 10)).toBe(1600);
    expect(badgeThreshold("streak", 5)).toBe(60);
    expect(badgeThreshold("allModes", 5)).toBe(10);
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

describe("Gesamtlevel", () => {
  const leer = emptyCounts();

  it("summiert die Stufen aller Abzeichen", () => {
    const log = {
      totalTrips: 8,
      lines: ["1", "2", "3", "4", "5"],
      days: ["2026-12-18", "2026-12-19"],
      counts: { ...leer, transfer: 1, bus: 5 },
    };
    // Fahrten 2, Linien 1, Serie 0, Wochenende 1, Umstieg 1, Bus 2 — Rest 0.
    expect(overallPoints(log)).toBe(7);
    expect(overallLevel(log)).toBe(2);
    expect(nextOverallLevel(log)).toBe(12);
    expect(overallLevel({ ...log, totalTrips: 0, lines: [], days: [], counts: leer })).toBe(0);
  });

  it("waechst ueber 44 Punkte hinaus weiter", () => {
    // Gesamtlevel hat keinen Endpunkt: ab 44 geht es in Acht-Punkte-Schritten
    // weiter, damit es mit den unbegrenzten Abzeichen mitwaechst.
    expect(overallLevelForPoints(0)).toBe(0);
    expect(overallLevelForPoints(2)).toBe(0);
    expect(overallLevelForPoints(3)).toBe(1);
    expect(overallLevelForPoints(44)).toBe(8);
    expect(overallLevelForPoints(52)).toBe(9);
    expect(overallLevelForPoints(60)).toBe(10);
    expect(overallLevelForPoints(100)).toBe(15);
  });

  it("meldet auf der letzten festen Gesamtstufe die naechste Schwelle", () => {
    const days: string[] = [];
    for (let index = 0; index < 60; index += 1) {
      const tag = new Date(Date.UTC(2026, 0, 1 + index));
      days.push(tag.toISOString().slice(0, 10));
    }
    const log = {
      totalTrips: 50,
      lines: Array.from({ length: 50 }, (_, index) => `L${index}`),
      days,
      counts: {
        transfer: 25,
        roundTrip: 10,
        train: 25,
        bus: 50,
        cableway: 10,
        allModes: 5,
      },
    };
    // Alles auf der letzten festen Schwelle plus eine Stufe: 45 Punkte.
    expect(overallPoints(log)).toBe(45);
    expect(overallLevel(log)).toBe(8);
    expect(nextOverallLevel(log)).toBe(52);
  });
});
