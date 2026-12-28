import { describe, expect, it, vi } from "vitest";
import type { Departure, DeparturesResult, TripRun } from "@/domain/departure";
import type { TrafficMessage } from "@/domain/message";
import type { CompanionPlan, CompanionState } from "@/domain/companion";
import { initialCompanionState } from "@/domain/companion";
import type { PushSendResult } from "@/server/push/dispatch";
import { emptyPushStore, type PushStore, type PushStoreData, type PushSubscriptionRecord } from "@/server/push/store";
import {
  COMPANION_DONE_LINGER_MS,
  companionKey,
  emptyCompanionStore,
  newLeaseOwner,
  type CompanionStore,
  type CompanionStoreData,
  type StoredCompanion,
} from "../store";
import { dispatchCompanions, storedCompanion } from "../evaluate";

const NOW = Date.parse("2026-12-18T09:00:00Z"); // 10:00 in Europe/Rome

class MemoryCompanionStore implements CompanionStore {
  data: CompanionStoreData;

  constructor(data: CompanionStoreData = emptyCompanionStore()) {
    this.data = structuredClone(data);
  }

  async read() {
    return structuredClone(this.data);
  }

  async write(data: CompanionStoreData) {
    this.data = structuredClone(data);
  }

  async saveJourney(key: string, journey: StoredCompanion) {
    this.data.journeys[key] = structuredClone(journey);
  }

  async deleteJourney(key: string, planId?: string) {
    if (planId && this.data.journeys[key]?.plan.id !== planId) return;
    delete this.data.journeys[key];
  }

  async acquire(owner: string, now: number) {
    if (this.data.lease && this.data.lease.until > now && this.data.lease.owner !== owner) {
      return false;
    }
    this.data.lease = { owner, until: now + 60_000 };
    return true;
  }

  async release(owner: string) {
    if (this.data.lease?.owner === owner) this.data.lease = null;
  }
}

class MemoryPushStore implements PushStore {
  constructor(private data: PushStoreData) {}
  async read() {
    return structuredClone(this.data);
  }
  async write(next: PushStoreData) {
    this.data = structuredClone(next);
  }
}

const ENDPOINT = "https://push.example/a";
const SUBSCRIPTION: PushSubscriptionRecord = {
  endpoint: ENDPOINT,
  keys: { p256dh: "p", auth: "a" },
  locale: "de",
  createdAt: 0,
  notified: {},
};

function plan(): CompanionPlan {
  return {
    id: "plan-1",
    createdAt: NOW,
    origin: { id: "66000468", name: "Bozen, Bahnhof" },
    destination: { id: "66000210", name: "Meran, Bahnhof" },
    legs: [
      {
        index: 0,
        line: "201",
        direction: "Meran",
        product: "Bus",
        mot: "5",
        tripKey: "4711",
        lineStateless: "apb:01201: :R:26a",
        date: "2026-12-18",
        from: { id: "66000468", name: "Bozen, Bahnhof", planned: "10:05", platform: "C" },
        to: { id: "66000210", name: "Meran, Bahnhof", planned: "10:40" },
      },
    ],
    leadMinutes: 5,
    alightStopsBefore: 2,
    noticeKeys: [],
  };
}

const RUN: TripRun = {
  destination: "Meran",
  lineName: "201",
  path: null,
  stops: [
    { id: "66000468", name: "Bozen, Bahnhof", time: "10:05", delayMin: 0, platform: "C" },
    { id: "66002084", name: "Bozen, Waltherplatz", time: "10:20", delayMin: 0 },
    { id: "66000200", name: "Terlan", time: "10:30", delayMin: 0 },
    { id: "66000210", name: "Meran, Bahnhof", time: "10:40", delayMin: 0 },
  ],
};

function departure(overrides: Partial<Departure> = {}): Departure {
  return {
    line: "201",
    product: "Bus",
    destination: "Meran",
    planned: "10:05",
    realtime: "10:05",
    punctuality: { kind: "known", delayMin: 0 },
    platform: "C",
    cancelled: false,
    countdownMin: 5,
    ...overrides,
  };
}

function setup(options: {
  plan?: CompanionPlan;
  state?: CompanionState;
  journey?: Partial<StoredCompanion>;
  departures?: Departure[];
  sendResult?: PushSendResult;
  messages?: TrafficMessage[];
  subscriptions?: boolean;
  lease?: CompanionStoreData["lease"];
} = {}) {
  const p = options.plan ?? plan();
  const state = options.state ?? initialCompanionState(p, NOW);
  const journey = storedCompanion(p, state, options.journey);
  const key = companionKey(ENDPOINT);
  const store = new MemoryCompanionStore({
    journeys: { [key]: journey },
    lease: options.lease ?? null,
  });
  const pushData = emptyPushStore();
  if (options.subscriptions !== false) pushData.subscriptions[key] = { ...SUBSCRIPTION };
  const pushStore = new MemoryPushStore(pushData);
  const sent: string[] = [];
  const deps = {
    store,
    pushStore,
    fetchTripRun: async () => RUN,
    fetchDepartures: async (): Promise<DeparturesResult> => ({
      stop: "66000468",
      departures: options.departures ?? [departure()],
    }),
    fetchMessages: async () => options.messages ?? [],
    send: async (_subscription: PushSubscriptionRecord, payload: string) => {
      sent.push(payload);
      return options.sendResult ?? "ok";
    },
    now: () => NOW,
    leaseOwner: () => newLeaseOwner(),
  };
  return { deps, store, sent, key };
}

describe("dispatchCompanions", () => {
  it("verschickt den Vorlauf und merkt sich das Ereignis", async () => {
    const { deps, store, sent, key } = setup();
    const result = await dispatchCompanions(deps);

    expect(result).toMatchObject({ skipped: false, evaluated: 1, sent: 1, failed: 0 });
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0]).title).toContain("In 5 Min");
    expect(store.data.journeys[key].state.sent).toHaveProperty(
      "plan-1:0:board-soon:lead",
    );
    expect(store.data.lease).toBeNull();
  });

  it("wertet dieselbe Fahrt nicht im Sekundentakt erneut aus", async () => {
    const { deps, store } = setup();
    await dispatchCompanions(deps);
    const second = await dispatchCompanions({
      ...deps,
      now: () => NOW + 10_000,
    });
    expect(second.evaluated).toBe(0);
    expect(store.data.journeys[companionKey(ENDPOINT)]).toBeTruthy();
  });

  it("meldet einen Ausfall aus der Abfahrtsliste", async () => {
    const { deps, sent } = setup({
      departures: [departure({ cancelled: true })],
      journey: { lastEvaluatedAt: 0 },
    });
    // 10:00 ist zu früh für den Vorlauf? Nein — 5 Minuten. Ausfall hat Vorrang.
    const result = await dispatchCompanions(deps);
    expect(result.sent).toBe(1);
    expect(JSON.parse(sent[0]).title).toBe("Fahrt fällt aus");
  });

  it("meldet ohne Abo nichts, schreibt den Zustand aber fort", async () => {
    const { deps, store, sent } = setup({ subscriptions: false });
    const result = await dispatchCompanions(deps);
    expect(sent).toEqual([]);
    expect(result.sent).toBe(0);
    expect(store.data.journeys[companionKey(ENDPOINT)].lastEvaluatedAt).toBe(NOW);
  });

  it("respektiert eine laufende Lease", async () => {
    const { deps } = setup({ lease: { owner: "anderer", until: NOW + 30_000 } });
    const result = await dispatchCompanions(deps);
    expect(result.skipped).toBe(true);
  });

  it("entfernt tote Abos samt Begleiter", async () => {
    const { deps, store } = setup({ sendResult: "gone" });
    const result = await dispatchCompanions(deps);
    expect(result.removed).toBe(1);
    expect(store.data.journeys[companionKey(ENDPOINT)]).toBeUndefined();
  });

  it("entfernt eine Fahrt von einem frueheren Tag, ohne EFA zu fragen", async () => {
    const { deps, store, key } = setup();
    const fetchTripRun = vi.fn(deps.fetchTripRun);
    const fetchDepartures = vi.fn(deps.fetchDepartures);
    // 19.12., 06:00 Ortszeit — der Plan ist vom 18.12., die Karenz von 24 h
    // ist noch nicht erreicht. Ohne Datumspruefung wartete er auf 10:05.
    const result = await dispatchCompanions({
      ...deps,
      fetchTripRun,
      fetchDepartures,
      now: () => Date.parse("2026-12-19T05:00:00Z"),
    });

    expect(result).toMatchObject({ removed: 1, evaluated: 0, sent: 0 });
    expect(store.data.journeys[key]).toBeUndefined();
    expect(fetchTripRun).not.toHaveBeenCalled();
    expect(fetchDepartures).not.toHaveBeenCalled();
  });

  it("räumt beendete Fahrten nach der Karenz ab", async () => {
    const p = plan();
    const done: CompanionState = { ...initialCompanionState(p, NOW), phase: "done" };
    const { deps, store } = setup({
      state: done,
      journey: { updatedAt: NOW - COMPANION_DONE_LINGER_MS - 1000 },
    });
    const result = await dispatchCompanions(deps);
    expect(result.removed).toBe(1);
    expect(store.data.journeys[companionKey(ENDPOINT)]).toBeUndefined();
  });

});

function walkPlan(): CompanionPlan {
  const p = plan();
  p.id = "walk-plan";
  p.origin = { id: "66000468", name: "Bozen, Bahnhof" };
  p.destination = { id: "66000210", name: "Meran, Bahnhof" };
  p.legs = [
    {
      ...p.legs[0],
      walk: true,
      line: "",
      product: "Fußweg",
      tripKey: undefined,
      lineStateless: undefined,
      from: { id: "66000468", name: "Bozen, Bahnhof", planned: "10:00", platform: null },
      to: { id: "66000210", name: "Meran, Bahnhof", planned: "10:10" },
      stops: [
        { id: "66000468", name: "Bozen, Bahnhof", planned: "10:00" },
        { id: "66000210", name: "Meran, Bahnhof", planned: "10:10" },
      ],
    },
  ];
  return p;
}

describe("dispatchCompanions: Fussweg", () => {
  it("meldet den Start eines Fusswegs ohne EFA-Verlauf", async () => {
    const p = walkPlan();
    const state = { ...initialCompanionState(p, NOW), lastEvaluatedAt: 0 };
    const { deps, sent, store } = setup({ plan: p, state });
    const fetchTripRun = vi.fn(deps.fetchTripRun);
    const fetchDepartures = vi.fn(deps.fetchDepartures);

    const result = await dispatchCompanions({ ...deps, fetchTripRun, fetchDepartures });

    expect(result.evaluated).toBe(1);
    expect(result.sent).toBe(1);
    expect(fetchTripRun).not.toHaveBeenCalled();
    expect(fetchDepartures).not.toHaveBeenCalled();
    expect(JSON.parse(sent[0]).title).toBe("Jetzt losgehen");
    expect(store.data.journeys[companionKey(ENDPOINT)]).toBeTruthy();
  });
});
