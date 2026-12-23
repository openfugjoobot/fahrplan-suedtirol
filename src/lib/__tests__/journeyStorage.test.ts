import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CompanionPlan } from "@/domain/companion";
import { emptyCounts } from "@/domain/journeyLog";
import { STORAGE_KEYS } from "../storageKeys";
import {
  JOURNEY_CHANGE_EVENT,
  readJourneyLog,
  recordJourneyPlan,
  writeJourneyLog,
} from "../journeyStorage";

const PLAN: CompanionPlan = {
  id: "plan-fahrtenbuch",
  createdAt: 1_700_000_000_000,
  origin: { id: "66000468", name: "Bozen, Bahnhof" },
  destination: { id: "66000210", name: "Meran, Bahnhof" },
  legs: [
    {
      index: 0,
      line: "201",
      direction: "Meran",
      product: "Bus",
      mot: "5",
      modeType: "3",
      from: { id: "66000468", name: "Bozen, Bahnhof", planned: "10:05" },
      to: { id: "66000210", name: "Meran, Bahnhof", planned: "10:40" },
    },
  ],
  leadMinutes: 5,
  alightStopsBefore: 2,
  noticeKeys: [],
};

describe("journeyStorage", () => {
  beforeEach(() => window.localStorage.clear());

  it("liefert ohne Eintrag ein leeres Fahrtenbuch", () => {
    expect(readJourneyLog()).toMatchObject({
      totalTrips: 0,
      entries: [],
      badges: [],
    });
  });

  it("verwirft kaputte Werte und falsche Formen", () => {
    window.localStorage.setItem(STORAGE_KEYS.journey, "{kaputt");
    expect(readJourneyLog().totalTrips).toBe(0);

    window.localStorage.setItem(
      STORAGE_KEYS.journey,
      JSON.stringify({
        totalTrips: -4,
        entries: [{ id: "x" }, "quatsch"],
        days: ["2026-12-19", "kein-datum"],
        badges: ["first", "erfunden"],
        lastUnlocked: { planId: "fremd", badges: ["five"] },
      }),
    );
    const log = readJourneyLog();
    expect(log.totalTrips).toBe(0);
    expect(log.entries).toEqual([]);
    expect(log.days).toEqual(["2026-12-19"]);
    // Altes Einzel-Abzeichen wird auf das Fahrten-Level migriert.
    expect(log.badges).toEqual(["trips"]);
    expect(log.lastUnlocked).toEqual({ planId: "fremd", badges: ["trips"] });
  });

  it("legt eine Fahrt unter fahrplan:journey ab und meldet die Aenderung", () => {
    const listener = vi.fn();
    window.addEventListener(JOURNEY_CHANGE_EVENT, listener);
    try {
      // 23:30 Uhr in Europe/Rome am 19.12.2026 (22:30 UTC).
      const at = Date.UTC(2026, 11, 19, 22, 30);
      const result = recordJourneyPlan(PLAN, at);
      expect(result.log.totalTrips).toBe(1);
      expect(result.log.entries[0].day).toBe("2026-12-19");
      expect(result.log.entries[0].origin).toBe("Bozen, Bahnhof");
      expect(result.unlocked).toEqual(["trips", "weekend", "bus"]);
      expect(listener).toHaveBeenCalledTimes(1);

      const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEYS.journey) ?? "null");
      expect(stored.totalTrips).toBe(1);
      expect(stored.entries[0].destination).toBe("Meran, Bahnhof");
    } finally {
      window.removeEventListener(JOURNEY_CHANGE_EVENT, listener);
    }
  });

  it("loest fuer dieselbe Fahrt kein zweites Event aus", () => {
    const listener = vi.fn();
    window.addEventListener(JOURNEY_CHANGE_EVENT, listener);
    try {
      recordJourneyPlan(PLAN, Date.now());
      const second = recordJourneyPlan(PLAN, Date.now());
      expect(second.unlocked).toEqual([]);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(readJourneyLog().totalTrips).toBe(1);
    } finally {
      window.removeEventListener(JOURNEY_CHANGE_EVENT, listener);
    }
  });

  it("normalisiert zu grosse Werte beim Lesen", () => {
    writeJourneyLog({
      version: 2,
      totalTrips: 0,
      entries: [
        {
          id: "a",
          completedAt: 1,
          day: "2026-12-19",
          origin: "Bozen, Bahnhof",
          destination: "Meran, Bahnhof",
          lines: ["201"],
          kinds: ["bus"],
          rides: 1,
        },
      ],
      days: ["2026-12-19"],
      lines: ["201"],
      kinds: ["bus"],
      counts: emptyCounts(),
      badges: ["trips"],
      lastUnlocked: { planId: "fremd", badges: ["trips"] },
    });
    const log = readJourneyLog();
    // Ein eingetragener Eintrag hebt totalTrips mindestens auf die Anzahl.
    expect(log.totalTrips).toBe(1);
    expect(log.lastUnlocked).toEqual({ planId: "fremd", badges: ["trips"] });
  });

  it("migriert ein Fahrtenbuch ohne Zaehler auf Version 2", () => {
    /*
      Version 1 kannte nur `hasTransfer` und die Verkehrsmittel-Liste. Die
      Zaehler werden aus den Eintraegen nachgerechnet und mit dem belegt, was
      die alten Kennzeichen sicher sagen — sonst faengt ein migriertes Buch
      bei null an, obwohl die Fahrt schon passiert ist.
    */
    window.localStorage.setItem(
      STORAGE_KEYS.journey,
      JSON.stringify({
        version: 1,
        totalTrips: 4,
        entries: [
          {
            id: "alt-2",
            completedAt: 2,
            day: "2026-12-18",
            origin: "Bozen, Bahnhof",
            destination: "Meran, Bahnhof",
            lines: ["201"],
            kinds: ["bus"],
            rides: 1,
          },
          {
            id: "alt-1",
            completedAt: 1,
            day: "2026-12-18",
            origin: "Meran, Bahnhof",
            destination: "Bozen, Bahnhof",
            lines: ["201"],
            kinds: ["bus"],
            rides: 1,
          },
        ],
        days: ["2026-12-18"],
        lines: ["201"],
        kinds: ["train", "bus"],
        hasTransfer: true,
        badges: ["trips", "transfer", "train", "bus", "roundTrip"],
        lastUnlocked: null,
      }),
    );

    const log = readJourneyLog();
    expect(log.version).toBe(2);
    // Die beiden Eintraege sind ein Rueckfahrt-Paar am selben Tag.
    expect(log.counts.roundTrip).toBe(1);
    // `hasTransfer` sagt nur „mindestens einmal"; die Eintraege zeigen keinen.
    expect(log.counts.transfer).toBe(1);
    expect(log.counts.train).toBe(1);
    expect(log.counts.bus).toBe(2);
    expect(log.counts.allModes).toBe(0);
  });
});
