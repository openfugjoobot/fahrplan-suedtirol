import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ConnectionsResult } from "@/domain/connection";
import type { DeparturesResult } from "@/domain/departure";
import { MemoryStatsStore } from "../store";
import { flushStats, resetStats } from "../recorder";
import { dayInRome } from "../time";
import {
  statsSource,
  stopCounterKey,
  trackConnectionSearch,
  trackDepartureSearch,
  trackStopSearch,
} from "../track";

const connections: ConnectionsResult = {
  origin: "Bozen, Busbahnhof",
  destination: "Bozen, Drususallee",
  connections: [],
  warnings: [],
  session: null,
};

const departures: DeparturesResult = {
  stop: "Bozen, Drususallee",
  departures: [],
};

const streetId =
  "streetID:1::22021008:-1:Drususallee:Bozen:Drususallee::Drususallee: 39100:ANY:DIVA_STREET:678149:348505:APBV:apb:0";

const basis = {
  locale: "de" as const,
  from: "66002958",
  to: "66002202",
};

beforeEach(() => resetStats());
afterEach(() => resetStats());

async function written() {
  const store = new MemoryStatsStore();
  await flushStats(store);
  return {
    doc: await store.readDay(dayInRome()),
    labels: await store.readLabels(),
  };
}

describe("Quelle (App/Landing Page)", () => {
  it("erkennt nur `landing` als Landing Page", () => {
    expect(statsSource("landing")).toBe("landing");
    expect(statsSource("app")).toBe("app");
    expect(statsSource(null)).toBe("app");
    expect(statsSource("irgendwas")).toBe("app");
  });

  it("zählt App-Suchen und legt keine Filterzähler an", async () => {
    trackConnectionSearch(basis, connections);
    trackStopSearch("app");
    const { doc } = await written();

    expect(doc.c["stop|66002958"]).toBe(1);
    expect(doc.c["stop|66002202"]).toBe(1);
    expect(doc.c["search|66002958>66002202"]).toBe(1);
    expect(doc.c["locale|de"]).toBe(1);
    expect(doc.c["source|landing"]).toBeUndefined();
    expect(Object.keys(doc.c).some((key) => key.startsWith("option|"))).toBe(false);
  });

  it("speichert keine IDs als Haltestellenname", async () => {
    // Ohne Verbindung fällt der Mapper auf die Anfrage-ID zurück.
    trackConnectionSearch(basis, {
      ...connections,
      origin: basis.from,
      destination: basis.to,
      connections: [],
    });
    const { labels } = await written();

    expect(labels["stop|66002958"]).toBeUndefined();
    expect(labels["stop|66002202"]).toBeUndefined();
  });

  it("trennt Landing-Aufrufe von der App", async () => {
    trackConnectionSearch({ ...basis, source: "landing" }, connections);
    trackStopSearch("landing");
    trackDepartureSearch(
      { locale: "de", stop: "66002202", source: "landing" },
      departures,
    );
    const { doc } = await written();

    expect(doc.c["source|landing"]).toBe(3);
    expect(doc.c["source|landing-connections"]).toBe(1);
    expect(doc.c["source|landing-departures"]).toBe(1);
    expect(doc.c["source|landing-stops"]).toBe(1);
    expect(doc.c["stop|landing:66002958"]).toBe(1);
    expect(doc.c["stop|landing:66002202"]).toBe(2);
    expect(doc.c["search|landing:66002958>66002202"]).toBe(1);
    // Keine App-Spuren.
    expect(doc.c["stop|66002202"]).toBeUndefined();
    expect(doc.c["locale|de"]).toBeUndefined();
  });

  it("hasht Straßen-IDs und behält den Namen im Label", async () => {
    const first = stopCounterKey(streetId);
    expect(first).toBe(stopCounterKey(streetId));
    expect(first).toMatch(/^h:[0-9a-f]{20}$/);
    // Kurze IDs bleiben unverändert.
    expect(stopCounterKey("66002202")).toBe("66002202");

    trackDepartureSearch(
      {
        locale: "de",
        stop: streetId,
        source: "landing",
      },
      departures,
    );
    const { doc, labels } = await written();
    expect(doc.c[`stop|landing:${first}`]).toBe(1);
    expect(labels[`stop|landing:${first}`]).toBe("Bozen, Drususallee");
  });
});
