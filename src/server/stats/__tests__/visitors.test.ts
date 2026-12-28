import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { MemoryStatsStore } from "../store";
import { flushStats, resetStats } from "../recorder";
import { dayInRome } from "../time";
import {
  clientAddress,
  countsVisitors,
  resetVisitorSalt,
  trackVisitor,
  visitorDigest,
  visitorOptOut,
} from "../visitors";

function request(headers: Record<string, string> = {}) {
  return new NextRequest(new URL("http://localhost/api/departures"), { headers });
}

beforeEach(() => {
  resetStats();
  resetVisitorSalt();
});

afterEach(() => {
  resetStats();
  resetVisitorSalt();
});

describe("Tagesbesucher", () => {
  it("bildet denselben Digest nur mit demselben Salz", () => {
    const first = visitorDigest("salz-a", "1.2.3.4", "Browser");
    expect(visitorDigest("salz-a", "1.2.3.4", "Browser")).toBe(first);
    expect(visitorDigest("salz-b", "1.2.3.4", "Browser")).not.toBe(first);
    expect(visitorDigest("salz-a", "5.6.7.8", "Browser")).not.toBe(first);
    expect(first).toMatch(/^[0-9a-f]{32}$/);
  });

  /*
    `x-forwarded-for` wächst nach hinten: der Client behauptet den ersten
    Eintrag, der Proxy hängt die echte Adresse an. Der letzte Eintrag ist
    deshalb der belastbare, der erste der, den ein Angreifer frei wählt.
  */
  it("nimmt die Adresse des Proxys, nicht die Behauptung des Clients", () => {
    expect(clientAddress(request({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe(
      "10.0.0.1",
    );
    expect(clientAddress(request({ "x-real-ip": "9.9.9.9" }))).toBe("9.9.9.9");
    expect(clientAddress(request())).toBeNull();
  });

  it("bevorzugt x-real-ip vor der Weiterleitungsliste", () => {
    const beide = request({
      "x-real-ip": "9.9.9.9",
      "x-forwarded-for": "6.6.6.6, 10.0.0.1",
    });
    expect(clientAddress(beide)).toBe("9.9.9.9");
  });

  it("zählt nur menschengetaktete Routen und respektiert DNT/GPC", () => {
    expect(countsVisitors("departures")).toBe(true);
    expect(countsVisitors("vehicles")).toBe(false);
    expect(visitorOptOut(request({ dnt: "1" }))).toBe(true);
    expect(visitorOptOut(request({ "sec-gpc": "1" }))).toBe(true);
    expect(visitorOptOut(request())).toBe(false);
  });

  it("legt einen Digest ab und zählt nicht doppelt", async () => {
    const store = new MemoryStatsStore();
    const headers = { "x-forwarded-for": "1.2.3.4", "user-agent": "Browser" };
    await trackVisitor(request(headers), "departures", store);
    await trackVisitor(request(headers), "departures", store);
    await trackVisitor(
      request({ "x-forwarded-for": "5.6.7.8", "user-agent": "Browser" }),
      "departures",
      store,
    );
    await flushStats(store);

    expect(await store.visitors([dayInRome()])).toEqual([2]);
  });

  it("zählt Poller und Opt-outs nicht als Besuch", async () => {
    const store = new MemoryStatsStore();
    await trackVisitor(request({ "x-forwarded-for": "1.2.3.4" }), "vehicles", store);
    await trackVisitor(request({ "x-forwarded-for": "1.2.3.4", dnt: "1" }), "departures", store);
    await flushStats(store);
    expect(await store.visitors([dayInRome()])).toEqual([0]);
  });
});
