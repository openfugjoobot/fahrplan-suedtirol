import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { initialCompanionState, type CompanionPlan } from "@/domain/companion";

const journeys = new Map<string, unknown>();

vi.mock("@/server/companion/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/companion/store")>();
  return {
    ...actual,
    createCompanionStore: () => ({
      async read() {
        return { journeys: Object.fromEntries(journeys), lease: null };
      },
      async write(data: { journeys: Record<string, unknown> }) {
        journeys.clear();
        for (const [key, value] of Object.entries(data.journeys)) journeys.set(key, value);
      },
      async saveJourney(key: string, journey: unknown) {
        journeys.set(key, journey);
      },
      async deleteJourney(key: string, planId?: string) {
        const current = journeys.get(key) as { plan?: { id?: string } } | undefined;
        if (planId && current?.plan?.id !== planId) return;
        journeys.delete(key);
      },
      async acquire() {
        return true;
      },
      async release() {},
    }),
  };
});

vi.mock("@/server/companion/dispatchUseCase", () => ({
  runCompanionDispatch: vi.fn(async () => ({
    skipped: false,
    evaluated: 1,
    sent: 2,
    removed: 0,
    failed: 0,
  })),
}));

import { DELETE, PATCH, POST } from "@/app/api/companion/route";
import { POST as dispatch } from "@/app/api/companion/dispatch/route";
import { companionKey } from "@/server/companion/store";

const ENDPOINT = "https://push.example/a";
const NOW = 1_700_000_000_000;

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
        tripKey: "4711",
        lineStateless: "apb:01201: :R:26a",
        date: "2026-12-18",
        from: { id: "66000468", name: "Bozen, Bahnhof", planned: "10:05" },
        to: { id: "66000210", name: "Meran, Bahnhof", planned: "10:40" },
      },
    ],
    leadMinutes: 5,
    alightStopsBefore: 2,
    noticeKeys: [],
  };
}

function request(url: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  return new NextRequest(new URL(url, "http://localhost"), init);
}

beforeEach(() => {
  journeys.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("/api/companion", () => {
  it("speichert eine Fahrt am Abo-Schluessel", async () => {
    const p = plan();
    const state = initialCompanionState(p, NOW);
    const response = await POST(
      request("/api/companion", {
        method: "POST",
        body: JSON.stringify({ endpoint: ENDPOINT, locale: "de", plan: p, state }),
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(journeys.has(companionKey(ENDPOINT))).toBe(true);
  });

  it("weist einen Zustand zu einem anderen Plan ab", async () => {
    const p = plan();
    const state = { ...initialCompanionState(p, NOW), planId: "fremd" };
    const response = await POST(
      request("/api/companion", {
        method: "POST",
        body: JSON.stringify({ endpoint: ENDPOINT, locale: "de", plan: p, state }),
      }),
    );
    expect(response.status).toBe(400);
    expect(journeys.size).toBe(0);
  });

  it("uebernimmt einen Phasenwechsel", async () => {
    const p = plan();
    const state = initialCompanionState(p, NOW);
    journeys.set(companionKey(ENDPOINT), { plan: p, state });
    const riding = { ...state, phase: "riding" as const, revision: 1 };
    const response = await PATCH(
      request("/api/companion", {
        method: "PATCH",
        body: JSON.stringify({ endpoint: ENDPOINT, state: riding }),
      }),
    );
    expect(response.status).toBe(200);
    const saved = journeys.get(companionKey(ENDPOINT)) as { state: { phase: string } };
    expect(saved.state.phase).toBe("riding");
  });

  /*
    Der Zustand kommt als Ganzes vom Geraet, inklusive `sent`. Ein verspaeteter
    PATCH (Wiederholung, zweiter Tab) darf den neueren Stand nicht
    zurueckdrehen — sonst gingen bereits gemeldete Ereignisse erneut raus.
  */
  it("ignoriert einen Zustand mit aelterer Revision", async () => {
    const p = plan();
    const aktuell = { ...initialCompanionState(p, NOW), phase: "riding" as const, revision: 5 };
    journeys.set(companionKey(ENDPOINT), { plan: p, state: aktuell });

    const alt = {
      ...initialCompanionState(p, NOW),
      phase: "before-boarding" as const,
      revision: 4,
    };
    const response = await PATCH(
      request("/api/companion", {
        method: "PATCH",
        body: JSON.stringify({ endpoint: ENDPOINT, state: alt }),
      }),
    );

    expect(response.status).toBe(200);
    const saved = journeys.get(companionKey(ENDPOINT)) as {
      state: { phase: string; revision: number };
    };
    expect(saved.state.phase).toBe("riding");
    expect(saved.state.revision).toBe(5);
  });

  it("weist ueberlange Textfelder ab", async () => {
    const p = plan();
    const state = initialCompanionState(p, NOW);
    const zuLang = {
      ...p,
      legs: [{ ...p.legs[0], line: "L".repeat(500) }],
    };

    const response = await POST(
      request("/api/companion", {
        method: "POST",
        body: JSON.stringify({ endpoint: ENDPOINT, locale: "de", plan: zuLang, state }),
      }),
    );

    expect(response.status).toBe(400);
  });

  it("weist einen Zustand mit zu vielen Ereignissen ab", async () => {
    const p = plan();
    const state = initialCompanionState(p, NOW);
    const sent = Object.fromEntries(
      Array.from({ length: 301 }, (_, i) => [`leg:${i}`, NOW]),
    );

    const response = await PATCH(
      request("/api/companion", {
        method: "PATCH",
        body: JSON.stringify({ endpoint: ENDPOINT, state: { ...state, sent } }),
      }),
    );

    expect(response.status).toBe(400);
  });

  it("entfernt den Begleiter", async () => {    const p = plan();
    journeys.set(companionKey(ENDPOINT), { plan: p, state: initialCompanionState(p, NOW) });
    const response = await DELETE(
      request("/api/companion", {
        method: "DELETE",
        body: JSON.stringify({ endpoint: ENDPOINT }),
      }),
    );
    expect(response.status).toBe(200);
    expect(journeys.size).toBe(0);
  });
});

describe("/api/companion/dispatch", () => {
  it("verlangt ein Secret", async () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("COMPANION_CRON_SECRET", "");
    const response = await dispatch(request("/api/companion/dispatch", { method: "POST" }));
    expect(response.status).toBe(503);
  });

  it("weist ein falsches Secret ab", async () => {
    vi.stubEnv("CRON_SECRET", "geheim");
    const response = await dispatch(
      request("/api/companion/dispatch", {
        method: "POST",
        headers: { authorization: "Bearer falsch" },
      }),
    );
    expect(response.status).toBe(401);
  });

  it("verschickt mit gueltigem Secret", async () => {
    vi.stubEnv("CRON_SECRET", "geheim");
    const response = await dispatch(
      request("/api/companion/dispatch", {
        method: "POST",
        headers: { authorization: "Bearer geheim" },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ sent: 2 });
  });

  it("akzeptiert das eigene Host-Secret", async () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("COMPANION_CRON_SECRET", "host-geheim");
    const response = await dispatch(
      request("/api/companion/dispatch", {
        method: "POST",
        headers: { authorization: "Bearer host-geheim" },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ sent: 2 });
  });

  it("weist ein falsches Host-Secret ab", async () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("COMPANION_CRON_SECRET", "host-geheim");
    const response = await dispatch(
      request("/api/companion/dispatch", {
        method: "POST",
        headers: { authorization: "Bearer falsch" },
      }),
    );
    expect(response.status).toBe(401);
  });
});
