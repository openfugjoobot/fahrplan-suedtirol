import { describe, expect, it } from "vitest";
import type { Connection, TripStop } from "@/domain/connection";
import { testHtml } from "@/test/sanitized";
import {
  COMPANION,
  companionGeofence,
  companionLegOver,
  companionStopRadii,
  companionStopRadius,
  initialCompanionState,
  planFromConnection,
  planFromDeparture,
  reduceCompanion,
  shiftClock,
  type CompanionLeg,
  type CompanionObservation,
  type CompanionPlan,
} from "@/domain/companion";

const NOW = 1_700_000_000_000;

function leg(index: number, overrides: Partial<CompanionLeg> = {}): CompanionLeg {
  return {
    index,
    line: "201",
    direction: "Meran",
    product: "Bus",
    mot: "5",
    tripKey: "1",
    lineStateless: "apb:01201: :R:26a",
    date: "2026-12-18",
    from: { id: "66000468", name: "Bozen, Bahnhof", planned: "10:05", platform: "C", coords: "11.358386,46.496637" },
    to: { id: "66000210", name: "Meran, Bahnhof", planned: "10:40", coords: "11.16,46.67" },
    ...overrides,
  };
}

function plan(legs: CompanionLeg[], overrides: Partial<CompanionPlan> = {}): CompanionPlan {
  return {
    id: "plan-1",
    createdAt: NOW,
    origin: { id: legs[0].from.id, name: legs[0].from.name },
    destination: { id: legs.at(-1)!.to.id, name: legs.at(-1)!.to.name },
    legs,
    leadMinutes: COMPANION.leadMinutes,
    alightStopsBefore: COMPANION.alightStopsBefore,
    noticeKeys: [],
    ...overrides,
  };
}

/** Vier Halte: Einstieg 10:05, zwei Zwischenhalte, Ziel 10:40. */
const STOPS: TripStop[] = [
  { id: "66000468", name: "Bozen, Bahnhof", time: "10:05", delayMin: 0, platform: "C", coords: "11.358386,46.496637" },
  { id: "66002084", name: "Bozen, Waltherplatz", time: "10:20", delayMin: 0 },
  { id: "66000200", name: "Terlan", time: "10:30", delayMin: 0 },
  { id: "66000210", name: "Meran, Bahnhof", time: "10:40", delayMin: 0, coords: "11.16,46.67" },
];

function obs(at: string, overrides: Partial<CompanionObservation> = {}): CompanionObservation {
  const [hour, minute] = at.split(":").map(Number);
  return {
    now: NOW,
    clockMin: hour * 60 + minute,
    stops: STOPS,
    ...overrides,
  };
}

function kinds(result: ReturnType<typeof reduceCompanion>): string[] {
  return result.events.map((event) => event.kind);
}

describe("reduceCompanion: Einstieg", () => {
  const p = plan([leg(0)]);

  it("meldet den Vorlauf und den Moment der Abfahrt", () => {
    const start = initialCompanionState(p, NOW);
    const soon = reduceCompanion(start, p, obs("10:00"));
    expect(kinds(soon)).toEqual(["board-soon"]);
    expect(soon.events[0].data.minutes).toBe(5);

    const now = reduceCompanion(soon.state, p, obs("10:04"));
    expect(kinds(now)).toEqual(["board-now"]);
  });

  it("nimmt den Einstieg nach der Abfahrt an, wenn niemand widerspricht", () => {
    const start = initialCompanionState(p, NOW);
    const result = reduceCompanion(start, p, obs("10:08"));
    expect(kinds(result)).toEqual(["boarded"]);
    expect(result.state.phase).toBe("riding");
  });

  it("meldet einen verpassten Einstieg, wenn die Ortung noch am Halt steht", () => {
    const start = initialCompanionState(p, NOW);
    const result = reduceCompanion(
      start,
      p,
      obs("10:09", { position: { lat: 46.496637, lon: 11.358386, accuracy: 10 } }),
    );
    expect(kinds(result)).toEqual(["missed"]);
    expect(result.state.phase).toBe("before-boarding");
  });

  it("meldet ein Fussweg nicht als verpasste Fahrt", () => {
    const walk = plan([leg(0, { walk: true, line: "" })]);
    const result = reduceCompanion(
      initialCompanionState(walk, NOW),
      walk,
      obs("10:09", { position: { lat: 46.496637, lon: 11.358386, accuracy: 10 } }),
    );
    expect(result.events).toEqual([]);
    expect(result.state.phase).toBe("before-boarding");
  });

  it('wertet das Weggehen nach „verpasst" nicht als Einstieg', () => {
    const start = initialCompanionState(p, NOW);
    const missed = reduceCompanion(
      start,
      p,
      obs("10:09", { position: { lat: 46.496637, lon: 11.358386, accuracy: 10 } }),
    );
    expect(kinds(missed)).toEqual(["missed"]);
    expect(missed.state.missedAt).not.toBeNull();

    const away = reduceCompanion(
      missed.state,
      p,
      obs("10:10", {
        stops: [],
        positionOnly: true,
        position: { lat: 46.501, lon: 11.358, accuracy: 10 },
      }),
    );
    expect(away.events).toEqual([]);
    expect(away.state.phase).toBe("before-boarding");
  });

  it("laesst eine neue, spaetere Abfahrt wieder automatisch einsteigen", () => {
    const inside = { lat: 46.496637, lon: 11.358386, accuracy: 10 };
    const away = { lat: 46.501, lon: 11.358, accuracy: 10 };
    const start = initialCompanionState(p, NOW);
    const missed = reduceCompanion(start, p, obs("10:09", { position: inside }));
    expect(kinds(missed)).toEqual(["missed"]);

    // EFA meldet +6: die Abfahrt ist erst 10:11 — der Merker faellt.
    const delayed = STOPS.map((stop, index) => ({
      ...stop,
      delayMin: index === 0 ? 6 : 0,
    }));
    const late = reduceCompanion(
      missed.state,
      p,
      obs("10:10", { stops: delayed, position: inside }),
    );
    expect(late.state.missedAt).toBeNull();

    const boarded = reduceCompanion(
      late.state,
      p,
      obs("10:12", { stops: delayed, position: away }),
    );
    expect(kinds(boarded)).toContain("boarded");
    expect(boarded.state.phase).toBe("riding");
  });

  it("erkennt den Einstieg, wenn die Ortung den Halt verlässt", () => {
    const atStop = reduceCompanion(
      initialCompanionState(p, NOW),
      p,
      obs("10:04", { position: { lat: 46.496637, lon: 11.358386, accuracy: 10 } }),
    );
    const away = reduceCompanion(
      atStop.state,
      p,
      obs("10:07", { position: { lat: 46.501, lon: 11.358, accuracy: 10 } }),
    );
    expect(kinds(away)).toContain("boarded");
    expect(away.state.phase).toBe("riding");
  });

  it("merkt sich den Fangradius auch ohne EFA-Takt und startet beim Verlassen", () => {
    const atStop = reduceCompanion(
      initialCompanionState(p, NOW),
      p,
      obs("09:55", {
        stops: [],
        positionOnly: true,
        position: { lat: 46.496637, lon: 11.358386, accuracy: 10 },
      }),
    );
    expect(atStop.events).toEqual([]);
    expect(atStop.state.lastFromDistanceM).toBeLessThanOrEqual(COMPANION.stopRadiusM);

    const away = reduceCompanion(
      atStop.state,
      p,
      obs("09:56", {
        stops: [],
        positionOnly: true,
        position: { lat: 46.501, lon: 11.358, accuracy: 10 },
      }),
    );
    expect(kinds(away)).toEqual(["boarded"]);
    expect(away.state.phase).toBe("riding");
  });

  it("startet nicht allein dadurch, dass der erste Fix ausserhalb liegt", () => {
    const result = reduceCompanion(
      initialCompanionState(p, NOW),
      p,
      obs("09:55", {
        stops: [],
        positionOnly: true,
        position: { lat: 46.501, lon: 11.358, accuracy: 10 },
      }),
    );
    expect(result.events).toEqual([]);
    expect(result.state.phase).toBe("before-boarding");
  });

  it("meldet bei reinen Positions-Fixes keine zeitgesteuerten Ereignisse", () => {
    const soon = reduceCompanion(
      initialCompanionState(p, NOW),
      p,
      obs("10:00", { stops: [], positionOnly: true }),
    );
    expect(soon.events).toEqual([]);
    expect(soon.state.phase).toBe("before-boarding");
  });
});

describe("reduceCompanion: Fahrt", () => {
  const p = plan([leg(0)]);
  const riding = reduceCompanion(initialCompanionState(p, NOW), p, obs("10:08")).state;

  it("meldet den Ausstieg zwei Halte vor dem Ziel", () => {
    const result = reduceCompanion(riding, p, obs("10:29"));
    expect(kinds(result)).toEqual(["alight-soon"]);
    expect(result.events[0].data.stopsRemaining).toBe(2);
  });

  it("meldet die Ankunft und beendet den Begleiter", () => {
    const result = reduceCompanion(riding, p, obs("10:40"));
    expect(kinds(result)).toEqual(["arrived"]);
    expect(result.state.phase).toBe("done");

    const again = reduceCompanion(result.state, p, obs("10:45"));
    expect(again.events).toEqual([]);
  });

  it("schaltet beim Verlassen des Ziel-Fangradius weiter, auch ohne EFA-Takt", () => {
    const atDestination = reduceCompanion(
      riding,
      p,
      obs("10:20", {
        stops: [],
        positionOnly: true,
        position: { lat: 46.67, lon: 11.16, accuracy: 10 },
      }),
    );
    expect(atDestination.events).toEqual([]);

    const away = reduceCompanion(
      atDestination.state,
      p,
      obs("10:21", {
        stops: [],
        positionOnly: true,
        position: { lat: 46.68, lon: 11.16, accuracy: 10 },
      }),
    );
    expect(kinds(away)).toEqual(["arrived"]);
    expect(away.state.phase).toBe("done");
    // Die Ankunft bleibt GPS-bestaetigt (Fahrtenbuch).
    expect(away.events[0].data.verified).toBe(1);
  });

  it("bestaetigt die Ankunft per GPS nur in Naehe des Zielhalts", () => {
    const atDestination = reduceCompanion(
      riding,
      p,
      obs("10:40", { position: { lat: 46.67, lon: 11.16, accuracy: 10 } }),
    );
    expect(atDestination.events[0].data).toMatchObject({
      gps: 1,
      coords: 1,
      verified: 1,
    });

    const farAway = reduceCompanion(
      riding,
      p,
      obs("10:40", { position: { lat: 46.496637, lon: 11.358386, accuracy: 10 } }),
    );
    expect(farAway.events[0].data).toMatchObject({
      gps: 1,
      coords: 1,
      verified: 0,
    });

    // Ohne Position bleibt der Zeit-Fallback offen.
    const withoutGps = reduceCompanion(riding, p, obs("10:40"));
    expect(withoutGps.events[0].data).toMatchObject({
      gps: 0,
      coords: 1,
      verified: 0,
    });
  });

  it("bestaetigt auch den manuellen Ausstieg per GPS, wenn eine Position vorliegt", () => {
    const atDestination = reduceCompanion(
      riding,
      p,
      obs("10:20", {
        manual: "alighted",
        position: { lat: 46.67, lon: 11.16, accuracy: 10 },
      }),
    );
    expect(kinds(atDestination)).toEqual(["arrived"]);
    expect(atDestination.events[0].data.verified).toBe(1);

    const farAway = reduceCompanion(
      riding,
      p,
      obs("10:20", {
        manual: "alighted",
        position: { lat: 46.496637, lon: 11.358386, accuracy: 10 },
      }),
    );
    expect(farAway.events[0].data.verified).toBe(0);
  });

  it("schreibt den Fortschritt gegen Planzeit plus Verspaetung fort", () => {
    const delayed = STOPS.map((stop) => ({ ...stop, delayMin: 2 }));
    // Terlan plant 10:30, mit +2 erst 10:32: um 10:30 noch nicht erreicht.
    const early = reduceCompanion(riding, p, obs("10:30", { stops: delayed }));
    expect(early.state.progressIndex).toBe(1);
    const onTime = reduceCompanion(riding, p, obs("10:32", { stops: delayed }));
    expect(onTime.state.progressIndex).toBe(2);
  });

  it("meldet eine Verspätung je Stufe genau einmal", () => {
    const first = reduceCompanion(riding, p, obs("10:10", {
      stops: STOPS.map((stop, index) => (index === 3 ? { ...stop, delayMin: 6 } : stop)),
    }));
    expect(kinds(first)).toEqual(["delay"]);
    expect(first.events[0].data.delayMin).toBe(6);
    // „neue Zeit" ist die tatsaechliche Ankunft (10:40 + 6), nicht die Planzeit.
    expect(first.events[0].data.time).toBe("10:46");

    const sameBand = reduceCompanion(first.state, p, obs("10:11", {
      stops: STOPS.map((stop, index) => (index === 3 ? { ...stop, delayMin: 7 } : stop)),
    }));
    expect(sameBand.events).toEqual([]);

    const higher = reduceCompanion(sameBand.state, p, obs("10:12", {
      stops: STOPS.map((stop, index) => (index === 3 ? { ...stop, delayMin: 11 } : stop)),
    }));
    expect(kinds(higher)).toEqual(["delay"]);
  });
});

/**
 * Fangradius: Betreten zaehlt jetzt auch (Ankunft am Ziel), und Wissen ueber
 * „wir waren im Radius" darf eine Auswertung ohne Fix nicht loeschen
 */
describe("reduceCompanion: Ankunft per Ortung", () => {
  const p = plan([leg(0)]);
  const riding = reduceCompanion(initialCompanionState(p, NOW), p, obs("10:08")).state;
  const atGoal = { lat: 46.67, lon: 11.16, accuracy: 10 };
  /** Bewusst vor der Planzeit (10:40): die Ortung soll entscheiden, nicht die Uhr. */
  const fixOnly = (
    at: number,
    position: { lat: number; lon: number; accuracy: number } | null,
  ) =>
    obs("10:20", {
      now: at,
      stops: [],
      positionOnly: true,
      ...(position ? { position } : {}),
    });

  it("erkennt die Ankunft, wenn man im Ziel-Fangradius stehen bleibt", () => {
    const entered = reduceCompanion(riding, p, fixOnly(NOW, atGoal));
    expect(entered.events).toEqual([]);
    expect(entered.state.phase).toBe("riding");
    expect(entered.state.atToSince).toBe(NOW);

    // Ein Fix weniger als `arriveDwellMs` spaeter ist noch keine Ankunft.
    const kurz = reduceCompanion(entered.state, p, fixOnly(NOW + 5_000, atGoal));
    expect(kurz.events).toEqual([]);

    const angekommen = reduceCompanion(
      kurz.state,
      p,
      fixOnly(NOW + COMPANION.arriveDwellMs + 1_000, atGoal),
    );
    expect(kinds(angekommen)).toEqual(["arrived"]);
    expect(angekommen.state.phase).toBe("done");
    expect(angekommen.events[0].data).toMatchObject({ gps: 1, coords: 1, verified: 1 });
  });

  it("zaehlt die Verweilzeit ueber Auswertungen ohne Fix hinweg", () => {
    const entered = reduceCompanion(riding, p, fixOnly(NOW, atGoal));
    expect(entered.state.atToSince).toBe(NOW);

    // EFA-Takt ohne Ortung (Fix steht gerade nicht an): Timer bleibt stehen.
    const blind = reduceCompanion(
      entered.state,
      p,
      obs("10:21", { now: NOW + 8_000, stops: [] }),
    );
    expect(blind.state.atToSince).toBe(NOW);
    expect(blind.events).toEqual([]);

    const angekommen = reduceCompanion(blind.state, p, fixOnly(NOW + 20_000, atGoal));
    expect(kinds(angekommen)).toEqual(["arrived"]);
    expect(angekommen.state.phase).toBe("done");
  });

  it("erkennt die Ankunft am Ende eines Fusswegs", () => {
    const walk = plan([
      leg(0, { walk: true, line: "", tripKey: undefined, lineStateless: undefined }),
    ]);
    const walking = reduceCompanion(
      initialCompanionState(walk, NOW),
      walk,
      obs("10:08", { stops: [], manual: "boarded" }),
    ).state;
    expect(walking.phase).toBe("riding");
    const entered = reduceCompanion(walking, walk, fixOnly(NOW, atGoal));
    const angekommen = reduceCompanion(
      entered.state,
      walk,
      fixOnly(NOW + COMPANION.arriveDwellMs + 1_000, atGoal),
    );
    expect(kinds(angekommen)).toEqual(["arrived"]);
    expect(angekommen.state.phase).toBe("done");
  });

  it("behaelt den Fangradius, wenn eine Auswertung ohne Ortung dazwischenkommt", () => {
    const atStop = reduceCompanion(
      initialCompanionState(p, NOW),
      p,
      obs("10:04", { position: { lat: 46.496637, lon: 11.358386, accuracy: 10 } }),
    );
    expect(atStop.state.lastFromDistanceM).toBeLessThanOrEqual(COMPANION.stopRadiusM);

    // 25-s-Takt, waehrend das Geraet gerade keinen Fix hat: darf nichts loeschen.
    const blind = reduceCompanion(atStop.state, p, obs("10:05", { stops: [] }));
    expect(blind.state.lastFromDistanceM).toBe(atStop.state.lastFromDistanceM);
    expect(blind.state.lastToDistanceM).toBe(atStop.state.lastToDistanceM);

    const weg = reduceCompanion(
      blind.state,
      p,
      obs("10:06", {
        stops: [],
        positionOnly: true,
        position: { lat: 46.501, lon: 11.358, accuracy: 10 },
      }),
    );
    expect(kinds(weg)).toEqual(["boarded"]);
    expect(weg.state.phase).toBe("riding");
  });
});

describe("reduceCompanion: Umstieg", () => {
  const first = leg(0, {
    to: { id: "66000210", name: "Meran, Bahnhof", planned: "10:40", coords: "11.16,46.67" },
  });
  const second = leg(1, {
    from: { id: "66000210", name: "Meran, Bahnhof", planned: "10:40", platform: "1", coords: "11.16,46.67" },
    to: { id: "66000468", name: "Bozen, Bahnhof", planned: "11:20", coords: "11.358386,46.496637" },
  });
  const p = plan([first, second]);

  it("wechselt am Umstiegshalt auf die nächste Etappe und warnt bei knappem Anschluss", () => {
    const riding = reduceCompanion(initialCompanionState(p, NOW), p, obs("10:08")).state;
    const transfer = reduceCompanion(riding, p, obs("10:40"));
    expect(kinds(transfer)).toEqual(["transfer", "transfer-risk"]);
    expect(transfer.state.phase).toBe("waiting-transfer");
    expect(transfer.state.legIndex).toBe(1);
    expect(transfer.state.lastArrivalMin).toBe(640);
  });

  it("erkennt den Einstieg in den naechsten Bus beim Verlassen des Fangbereichs", () => {
    const p2 = plan([
      first,
      leg(1, {
        from: { ...second.from, planned: "10:50" },
        to: second.to,
      }),
    ]);
    const riding = reduceCompanion(initialCompanionState(p2, NOW), p2, obs("10:08")).state;
    const atTransferStop = {
      lat: 46.67,
      lon: 11.16,
      accuracy: 10,
    };
    const transfer = reduceCompanion(
      riding,
      p2,
      obs("10:40", { position: atTransferStop }),
    );
    expect(transfer.state.phase).toBe("waiting-transfer");
    // Im Fangbereich am Umstiegshalt: der neue Einstiegshalt ist bekannt.
    expect(transfer.state.lastFromDistanceM).toBeLessThanOrEqual(COMPANION.stopRadiusM);

    const nextStops: TripStop[] = [
      { id: "66000210", name: "Meran, Bahnhof", time: "10:50", delayMin: 0, platform: "1", coords: "11.16,46.67" },
      { id: "66000468", name: "Bozen, Bahnhof", time: "11:20", delayMin: 0, coords: "11.358386,46.496637" },
    ];
    const left = reduceCompanion(
      transfer.state,
      p2,
      obs("10:42", {
        stops: nextStops,
        position: { lat: 46.673, lon: 11.16, accuracy: 10 },
      }),
    );
    expect(kinds(left)).toContain("boarded");
    expect(left.state.phase).toBe("riding");
  });

  it("wechselt schon beim Erreichen des Umstiegshalts, ohne auf die Uhr zu warten", () => {
    const riding = reduceCompanion(initialCompanionState(p, NOW), p, obs("10:08")).state;
    const atStop = { lat: 46.67, lon: 11.16, accuracy: 10 };
    const entered = reduceCompanion(
      riding,
      p,
      obs("10:36", { now: NOW, stops: [], positionOnly: true, position: atStop }),
    );
    expect(entered.events).toEqual([]);
    expect(entered.state.phase).toBe("riding");

    const transfer = reduceCompanion(
      entered.state,
      p,
      obs("10:36", {
        now: NOW + COMPANION.arriveDwellMs + 1_000,
        stops: [],
        positionOnly: true,
        position: atStop,
      }),
    );
    expect(kinds(transfer)).toEqual(["transfer"]);
    expect(transfer.state.phase).toBe("waiting-transfer");
    expect(transfer.state.legIndex).toBe(1);
    // Der Umstiegshalt ist der Einstiegshalt der naechsten Etappe.
    expect(transfer.state.lastFromDistanceM).toBeLessThanOrEqual(COMPANION.stopRadiusM);
    expect(transfer.state.atToSince).toBeNull();
  });

  it("nimmt den Einstieg in die nächste Etappe an", () => {
    const riding = reduceCompanion(initialCompanionState(p, NOW), p, obs("10:08")).state;
    const transfer = reduceCompanion(riding, p, obs("10:40")).state;
    const nextStops: TripStop[] = [
      { id: "66000210", name: "Meran, Bahnhof", time: "10:40", delayMin: 0, platform: "1" },
      { id: "66000200", name: "Terlan", time: "11:00", delayMin: 0 },
      { id: "66000468", name: "Bozen, Bahnhof", time: "11:20", delayMin: 0 },
    ];
    const boarded = reduceCompanion(transfer, p, obs("10:43", { stops: nextStops }));
    // Zwei Halte bis zum Ziel: der Ausstiegshinweis kommt gleich mit.
    expect(kinds(boarded)).toEqual(["boarded", "alight-soon"]);
    expect(boarded.state.phase).toBe("riding");
  });
});

describe("reduceCompanion: Störungen und Korrekturen", () => {
  const p = plan([leg(0)]);

  it("beendet bei Ausfall", () => {
    const result = reduceCompanion(initialCompanionState(p, NOW), p, obs("10:00", { cancelled: true }));
    expect(kinds(result)).toEqual(["cancelled"]);
    expect(result.state.phase).toBe("cancelled");
    expect(reduceCompanion(result.state, p, obs("10:01")).events).toEqual([]);
  });

  it("nimmt eine manuelle Ausstiegsmeldung als Ankunft", () => {
    const riding = reduceCompanion(initialCompanionState(p, NOW), p, obs("10:08")).state;
    const result = reduceCompanion(riding, p, obs("10:20", { manual: "alighted" }));
    expect(kinds(result)).toEqual(["arrived"]);
    expect(result.state.phase).toBe("done");
  });

  it("meldet neue Meldungen, aber nicht die beim Start bekannten", () => {
    const withNotice = plan([leg(0)], { noticeKeys: ["notice:Alte Meldung|Inhalt"] });
    const result = reduceCompanion(
      initialCompanionState(withNotice, NOW),
      withNotice,
      obs("09:50", {
        notices: [
          { title: "Alte Meldung", html: testHtml("Inhalt") },
          { title: "Neue Sperre", html: testHtml("Haltestelle fällt aus") },
        ],
      }),
    );
    expect(kinds(result)).toEqual(["notice"]);
    expect(result.events[0].data.title).toBe("Neue Sperre");
  });
});

describe("planFromConnection", () => {
  it("nimmt Fußwege als Etappen auf und übernimmt die Fahrtkennung", () => {
    const connection: Connection = {
      depart: "10:00",
      arrive: "11:20",
      duration: "01:20",
      interchange: 0,
      legs: [
        {
          line: "",
          product: "Fußweg",
          destination: "Bahnhof",
          durationMin: 8,
          modeType: "100",
          departure: {
            id: "start",
            name: "Reischach, Dorf",
            platform: null,
            planned: "09:55",
            realtime: null,
            date: "2026-12-18",
            punctuality: { kind: "unknown" },
            cancelled: false,
            coords: "11.35,46.49",
          },
          arrival: {
            id: "66000468",
            name: "Bozen, Bahnhof",
            platform: null,
            planned: "10:03",
            realtime: null,
            date: "2026-12-18",
            punctuality: { kind: "unknown" },
            cancelled: false,
            coords: "11.358386,46.496637",
          },
          intermediateStops: [],
        },
        {
          line: "201",
          product: "Bus",
          destination: "Meran",
          durationMin: 72,
          modeType: "6",
          code: "0",
          symbol: "REG",
          mot: "5",
          tripKey: "4711",
          lineStateless: "apb:01201: :R:26a",
          path: "11.358386,46.496637 11.36,46.52 11.16,46.67",
          departure: {
            id: "66000468",
            name: "Bozen, Bahnhof",
            platform: "C",
            planned: "10:05",
            realtime: null,
            date: "2026-12-18",
            punctuality: { kind: "unknown" },
            cancelled: false,
            coords: "11.358386,46.496637",
          },
          arrival: {
            id: "66000210",
            name: "Meran, Bahnhof",
            platform: "1",
            planned: "11:20",
            realtime: null,
            date: "2026-12-18",
            punctuality: { kind: "unknown" },
            cancelled: false,
            coords: "11.16,46.67",
          },
          intermediateStops: [],
        },
      ],
    };

    const built = planFromConnection(connection, { id: "p1", createdAt: NOW });
    expect(built?.legs).toHaveLength(2);
    expect(built?.legs[0]).toMatchObject({ walk: true, product: "Fußweg" });
    expect(built?.legs[0].stops?.length).toBe(2);
    expect(built?.legs[1]).toMatchObject({
      line: "201",
      tripKey: "4711",
      lineStateless: "apb:01201: :R:26a",
      date: "2026-12-18",
      modeType: "6",
      code: "0",
      symbol: "REG",
      walk: false,
    });
    expect(built?.origin.name).toBe("Reischach, Dorf");
    expect(built?.destination.name).toBe("Meran, Bahnhof");
  });

  it("nimmt die Meldungen der Etappe in den Plan", () => {
    /*
      EFA haengt Meldungen an die Etappe (Bauarbeiten, Umleitung). Der
      Begleiter zeigt sie als eigene Sektion — dafuer muessen sie im Plan
      stehen.
    */
    const halt = (id: string, name: string, planned: string) => ({
      id,
      name,
      platform: null,
      planned,
      realtime: null,
      date: "2026-12-18",
      punctuality: { kind: "unknown" as const },
      cancelled: false,
      coords: "11.35,46.49",
    });
    const connection: Connection = {
      depart: "10:05",
      arrive: "10:40",
      duration: "00:35",
      interchange: 0,
      legs: [
        {
          line: "201",
          product: "Bus",
          destination: "Meran",
          durationMin: 35,
          modeType: "6",
          code: "0",
          symbol: "REG",
          mot: "5",
          tripKey: "4711",
          lineStateless: "apb:01201: :R:26a",
          departure: halt("66000468", "Bozen, Bahnhof", "10:05"),
          arrival: halt("66000210", "Meran, Bahnhof", "10:40"),
          intermediateStops: [],
          notices: [{ title: "Baustelle", html: testHtml("<p>Umleitung ueber Terlan</p>") }],
        },
      ],
    };

    const built = planFromConnection(connection, { id: "p2", createdAt: NOW });
    expect(built?.legs[0].notices).toEqual([
      { title: "Baustelle", html: testHtml("<p>Umleitung ueber Terlan</p>") },
    ]);
  });

  it("gibt ohne Fahrt-Etappe keinen Plan zurück", () => {
    const connection: Connection = {
      depart: null,
      arrive: null,
      duration: "00:08",
      interchange: 0,
      legs: [
        {
          line: "",
          product: "Fußweg",
          destination: "Bahnhof",
          durationMin: 8,
          modeType: "99",
          departure: null,
          arrival: null,
          intermediateStops: [],
        },
      ],
    };
    expect(planFromConnection(connection, { id: "p1", createdAt: NOW })).toBeNull();
  });

  it("baut aus einer Abfahrt eine Etappe mit Ziel aus dem Verlauf", () => {
    const built = planFromDeparture(
      {
        stopId: "66000468",
        stopName: "Bozen, Bahnhof",
        line: "201",
        product: "Bus",
        mot: "5",
        destination: "Meran",
        planned: "10:05",
        realtime: null,
        punctuality: { kind: "unknown" },
        countdownMin: 5,
        platform: "C",
        date: "2026-12-18",
        tripKey: "4711",
        lineStateless: "apb:01201: :R:26a",
        nextStops: [
          { id: "66002084", name: "Bozen, Waltherplatz", time: "10:20", delayMin: 0 },
          { id: "66000210", name: "Meran, Bahnhof", time: "10:40", delayMin: 0, coords: "11.16,46.67" },
        ],
      },
      { id: "p1", createdAt: NOW },
    );
    expect(built?.legs).toHaveLength(1);
    expect(built?.legs[0].from).toMatchObject({ id: "66000468", name: "Bozen, Bahnhof", platform: "C" });
    expect(built?.legs[0].to).toMatchObject({ id: "66000210", name: "Meran, Bahnhof" });
    expect(built?.legs[0].stops).toHaveLength(3);
    expect(built?.legs[0].stops?.at(-1)?.name).toBe("Meran, Bahnhof");
    expect(built?.destination.name).toBe("Meran");
  });

});

describe("reduceCompanion: Fußweg", () => {
  const walkStops: TripStop[] = [
    { id: "66000468", name: "Bozen, Bahnhof", time: "10:00", delayMin: null },
    { id: "66000210", name: "Meran, Bahnhof", time: "10:10", delayMin: null },
  ];
  const walkLeg = leg(0, {
    walk: true,
    line: "",
    product: "Fußweg",
    direction: "Meran",
    tripKey: undefined,
    lineStateless: undefined,
    from: { ...leg(0).from, planned: "10:00" },
    to: { ...leg(0).to, planned: "10:10" },
    stops: walkStops.map((stop) => ({
      id: stop.id,
      name: stop.name,
      planned: stop.time,
      coords: stop.coords,
    })),
  });
  const p = plan([walkLeg]);

  it("kuendigt den Fussweg vor dem Start an", () => {
    const result = reduceCompanion(initialCompanionState(p, NOW), p, obs("09:55", { stops: walkStops }));
    expect(kinds(result)).toEqual(["board-soon"]);
    expect(result.events[0].data.walk).toBe(1);
    expect(result.events[0].data.to).toBe("Meran, Bahnhof");
  });

  it("startet und beendet den Fussweg anhand der Planzeiten", () => {
    const start = reduceCompanion(initialCompanionState(p, NOW), p, obs("09:55", { stops: walkStops }));
    const boarded = reduceCompanion(start.state, p, obs("10:05", { stops: walkStops }));
    expect(kinds(boarded)).toEqual(["boarded"]);
    expect(boarded.events[0].data.walk).toBe(1);

    const arrived = reduceCompanion(boarded.state, p, obs("10:11", { stops: walkStops }));
    expect(kinds(arrived)).toEqual(["arrived"]);
    expect(arrived.state.phase).toBe("done");
  });
});

describe("companionGeofence", () => {
  const p = plan([leg(0)]);

  it("liegt vor dem Einsteigen am Einstiegshalt und beim Fahren am Ausstiegshalt", () => {
    const before = initialCompanionState(p, NOW);
    const from = companionGeofence(p, before, null);
    expect(from).toMatchObject({
      target: "from",
      stopName: "Bozen, Bahnhof",
      radiusM: 60,
      inside: false,
    });
    expect(from?.lat).toBeCloseTo(46.496637, 5);
    expect(from?.lon).toBeCloseTo(11.358386, 5);

    const riding = { ...before, phase: "riding" as const };
    const to = companionGeofence(p, riding, null);
    expect(to).toMatchObject({
      target: "to",
      stopName: "Meran, Bahnhof",
      radiusM: 60,
    });
    expect(to?.lat).toBeCloseTo(46.67, 2);
  });

  it("springt an, sobald die Position im Fangbereich liegt", () => {
    const before = initialCompanionState(p, NOW);
    const drin = companionGeofence(p, before, {
      lat: 46.497,
      lon: 11.358386,
      accuracy: 10,
    });
    expect(drin?.inside).toBe(true);

    const knappDraussen = companionGeofence(p, before, {
      lat: 46.5,
      lon: 11.358386,
      accuracy: 10,
    });
    expect(knappDraussen?.inside).toBe(false);
  });

  it("nutzt den groesseren Radius bei ungenauer Ortung", () => {
    const before = initialCompanionState(p, NOW);
    // ~222 m entfernt: bei 60 m draussen, bei 300 m Fangradius (accuracy 200) drin.
    const position = { lat: 46.498637, lon: 11.358386, accuracy: 200 };
    const geo = companionGeofence(p, before, position);
    expect(geo?.radiusM).toBe(300);
    expect(geo?.inside).toBe(true);
    expect(companionStopRadius(null)).toBe(60);
    expect(companionStopRadius(200)).toBe(300);
  });

  it("zeigt am Ziel, bei Ausfall und ohne Koordinaten keinen Fangbereich", () => {
    const state = initialCompanionState(p, NOW);
    expect(companionGeofence(p, { ...state, phase: "done" }, null)).toBeNull();
    expect(companionGeofence(p, { ...state, phase: "cancelled" }, null)).toBeNull();
    expect(companionGeofence(null, state, null)).toBeNull();
    const ohne = plan([
      leg(0, {
        from: { id: "1", name: "Ohne Koordinaten", planned: "10:05" },
      }),
    ]);
    expect(companionGeofence(ohne, initialCompanionState(ohne, NOW), null)).toBeNull();
  });
});

describe("companionStopRadii", () => {
  const stops = [
    { id: "66000468", name: "Bozen, Bahnhof", planned: "10:05", coords: "11.358386,46.496637" },
    { id: "66002084", name: "Bozen, Waltherplatz", planned: "10:20", coords: "11.354139,46.497877" },
    { id: "66000200", name: "Terlan", planned: "10:30", coords: "11.25,46.54" },
    { id: "66000210", name: "Meran, Bahnhof", planned: "10:40", coords: "11.16,46.67" },
  ];
  const p = plan([
    leg(0, {
      from: stops[0],
      to: stops[3],
      stops,
    }),
  ]);

  it("zeichnet alle Halte mit demselben Fangradius und markiert Einstieg und Ausstieg", () => {
    const before = initialCompanionState(p, NOW);
    const position = { lat: 46.497, lon: 11.358386, accuracy: 10 };
    const radii = companionStopRadii(p, before, position);
    expect(radii.map((entry) => entry.stopName)).toEqual(stops.map((stop) => stop.name));
    expect(radii.every((entry) => entry.radiusM === 60)).toBe(true);
    expect(radii[0]).toMatchObject({ target: "from", inside: true });
    expect(radii[1]).toMatchObject({ target: "stop", inside: false });

    const riding = { ...before, phase: "riding" as const };
    const during = companionStopRadii(p, riding, position);
    expect(during[0]).toMatchObject({ target: "stop", inside: true });
    expect(during[3]).toMatchObject({ target: "to", inside: false });
  });

  it("laesst doppelte Umstiegshalte nur einmal erscheinen", () => {
    const second = leg(1, {
      from: stops[3],
      to: stops[0],
      stops: [stops[3], stops[0]],
    });
    const two = plan([
      leg(0, { from: stops[0], to: stops[3], stops }),
      second,
    ]);
    const before = initialCompanionState(two, NOW);
    const radii = companionStopRadii(two, before, null);
    expect(radii.map((entry) => entry.stopName)).toEqual(stops.map((stop) => stop.name));
    expect(companionStopRadii(two, { ...before, phase: "done" }, null)).toEqual([]);
  });
});

describe("reduceCompanion: Fortschritt vor dem Einstieg", () => {
  const p = plan([leg(0)]);

  it("zaehlt waehrend der Wartezeit nicht bis zum spaeteren Halt hoch", () => {
    const start = initialCompanionState(p, NOW);
    const boarded = reduceCompanion(start, p, obs("10:39"));
    // Auto-Einstieg am Anfang: Stand bleibt am Einstiegshalt, nicht bei Terlan.
    expect(boarded.events.map((event) => event.kind)).toContain("boarded");
    expect(boarded.state.phase).toBe("riding");
    expect(boarded.state.progressIndex).toBe(0);
  });

  it("setzt den Stand beim manuellen Einstieg auf den Einstiegshalt zurueck", () => {
    const start = {
      ...initialCompanionState(p, NOW),
      phase: "riding" as const,
      progressIndex: 2,
    };
    const result = reduceCompanion(start, p, obs("10:39", { manual: "boarded", stops: [] }));
    expect(result.state.progressIndex).toBe(0);
  });
});

describe("companionLegOver", () => {
  // Die Etappe im Fixture faehrt am 18.12. von 10:05 bis 10:40.
  it("laesst die Etappe an ihrem eigenen Tag laufen", () => {
    expect(companionLegOver(leg(0), "2026-12-18", 10 * 60)).toBe(false);
  });

  it("erkennt eine Etappe von gestern", () => {
    expect(companionLegOver(leg(0), "2026-12-19", 6 * 60)).toBe(true);
  });

  it("ist mehrere Tage spaeter ebenfalls vorbei", () => {
    expect(companionLegOver(leg(0), "2026-12-28", 6 * 60)).toBe(true);
  });

  it("beendet eine Etappe am Folgetag auch vor ihrer Abfahrtszeit", () => {
    // Der gemeldete Fall: Plan vom 22.12., morgens um 06:38 wieder angemeldet.
    // Ohne Datum wartete er auf 11:39 — sechs Tage zu spaet.
    expect(companionLegOver(leg(0), "2026-12-19", 0)).toBe(true);
  });

  it("laesst eine Mitternachtsfahrt bis zur Ankunft weiterlaufen", () => {
    const night = leg(0, {
      from: { id: "66000468", name: "Bozen, Bahnhof", planned: "23:50", coords: "11.35,46.49" },
      to: { id: "66000210", name: "Meran, Bahnhof", planned: "00:20", coords: "11.16,46.67" },
    });
    expect(companionLegOver(night, "2026-12-19", 5)).toBe(false);
    expect(companionLegOver(night, "2026-12-19", 25)).toBe(true);
  });

  it("laesst Plaene ohne Datum unangetastet", () => {
    expect(companionLegOver(leg(0, { date: undefined }), "2026-12-28", 6 * 60)).toBe(false);
  });

  it("behauptet nichts bei kaputtem Datum", () => {
    expect(companionLegOver(leg(0, { date: "18.12.2026" }), "2026-12-28", 6 * 60)).toBe(false);
  });
});

describe("shiftClock", () => {
  it("verschiebt um Minuten, auch ueber Mitternacht", () => {
    // Dieselbe Rechnung stand dreimal im Code („statt 17:25", Plan, Ansicht).
    expect(shiftClock("17:25", 5)).toBe("17:30");
    expect(shiftClock("23:55", 10)).toBe("00:05");
    expect(shiftClock("00:05", -10)).toBe("23:55");
  });

  it("nimmt einstellige Stunden an", () => {
    expect(shiftClock("7:05", 5)).toBe("07:10");
  });

  it("behauptet keine Uhrzeit, wenn keine da ist", () => {
    // Fuer den Aufrufer ist das der Unterschied zwischen „unbekannt" und 00:00.
    expect(shiftClock(null, 5)).toBeNull();
    expect(shiftClock("", 5)).toBeNull();
    expect(shiftClock("gleich", 5)).toBeNull();
    expect(shiftClock("17:25", null)).toBeNull();
  });

  it("rechnet mit einer Verspaetung von 0 unveraendert", () => {
    expect(shiftClock("17:25", 0)).toBe("17:25");
  });
});
