import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { MemoryStatsStore } from "../store";
import { flushStats, pendingEvents, resetStats } from "../recorder";
import { dayInRome } from "../time";
import { withStats } from "../withStats";

afterEach(() => {
  resetStats();
});

function request(url = "http://localhost/api/departures") {
  return new NextRequest(new URL(url));
}

async function read() {
  const store = new MemoryStatsStore();
  await flushStats(store);
  return store.readDay(dayInRome());
}

describe("withStats", () => {
  it("zählt erfolgreiche Aufrufe und lässt die Antwort unverändert", async () => {
    const handler = withStats("departures", async () => new Response("ok", { status: 200 }));
    const response = await handler(request());
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");

    const doc = await read();
    expect(doc.c["api|departures"]).toBe(1);
    expect(Object.keys(doc.s)).toHaveLength(1);
  });

  it("zählt Fehlerstatus als eigene Art und wirft Fehler weiter", async () => {
    const rejected = withStats("connections", async () => new Response("nope", { status: 502 }));
    await rejected(request());

    const broken = withStats("connections", async () => {
      throw new Error("boom");
    });
    await expect(broken(request())).rejects.toThrow("boom");

    const doc = await read();
    expect(doc.c["api_err|connections:502"]).toBe(1);
    expect(doc.c["api_err|connections:500"]).toBe(1);
    expect(doc.c["api|connections"]).toBeUndefined();
  });

  it("zählt den Fahrzeug-Poller nicht", async () => {
    const handler = withStats("vehicles", async () => new Response("ok"));
    await handler(request("http://localhost/api/vehicles"));

    expect(pendingEvents()).toBe(0);
    const doc = await read();
    expect(doc.c["api|vehicles"]).toBeUndefined();
    expect(doc.s).toEqual({});
  });

  it("verliert bei abgeschalteter Statistik nichts, weil nichts gespeichert wird", async () => {
    const previous = process.env.STATS_ENABLED;
    process.env.STATS_ENABLED = "0";
    try {
      const handler = withStats("stops", async () => new Response("ok"));
      await handler(request("http://localhost/api/stops"));
      expect(pendingEvents()).toBe(0);
    } finally {
      if (previous === undefined) delete process.env.STATS_ENABLED;
      else process.env.STATS_ENABLED = previous;
    }
  });
});
