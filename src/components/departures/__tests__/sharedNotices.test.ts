import { describe, expect, it } from "vitest";
import type { Departure } from "@/domain/departure";
import { sharedNotices } from "../NearbyDepartures";

const notice = (title: string, html = "<p>x</p>") => ({ title, html, type: "stopInfo" });
const dep = (line: string, notices?: ReturnType<typeof notice>[]): Departure =>
  ({
    line,
    product: "Bus",
    destination: "irgendwo",
    planned: "09:09",
    realtime: null,
    punctuality: { kind: "unknown" },
    platform: null,
    countdownMin: null,
    notices,
  }) as Departure;

describe("sharedNotices", () => {
  it("zieht eine Meldung heraus, die an mehreren Abfahrten hängt", () => {
    const gemeinsam = notice("Linien 442 und 443", "<p>gesperrt</p>");
    const shared = sharedNotices([
      dep("443", [gemeinsam]),
      dep("442", [gemeinsam]),
      dep("443", [gemeinsam]),
    ]);
    expect(shared).toHaveLength(1);
    expect(shared[0].title).toBe("Linien 442 und 443");
  });

  it("lässt eine Meldung an nur EINER Abfahrt in der Zeile", () => {
    expect(sharedNotices([dep("443", [notice("nur hier")]), dep("442")])).toHaveLength(0);
  });

  it("zählt dieselbe Meldung nicht doppelt, wenn sie zweimal an einer Fahrt steht", () => {
    const doppelt = notice("Sperre", "<p>gleich</p>");
    expect(sharedNotices([dep("443", [doppelt, doppelt]), dep("442", [doppelt])])).toHaveLength(1);
  });

  it("unterscheidet Meldungen an Inhalt, nicht nur am Titel", () => {
    const a = notice("Hinweis", "<p>Umleitung A</p>");
    const b = notice("Hinweis", "<p>Umleitung B</p>");
    expect(sharedNotices([dep("443", [a]), dep("442", [b])])).toHaveLength(0);
  });

  it("kommt ohne Meldungen klar", () => {
    expect(sharedNotices([dep("443"), dep("442")])).toHaveLength(0);
    expect(sharedNotices([])).toHaveLength(0);
  });
});

describe("sortGroupsByDistance", () => {
  const g = (stopName: string, meters: number | null) => ({
    stopName,
    departures: [{ line: "1", distanceMeters: meters } as never],
  });

  it("sortiert die nächste Haltestelle zuerst", async () => {
    const { sortGroupsByDistance } = await import("../NearbyDepartures");
    const out = sortGroupsByDistance([g("weit", 900), g("nah", 80), g("mittel", 400)]);
    expect(out.map((x) => x.stopName)).toEqual(["nah", "mittel", "weit"]);
  });

  it("stellt Gruppen ohne Entfernung ans Ende", async () => {
    const { sortGroupsByDistance } = await import("../NearbyDepartures");
    const out = sortGroupsByDistance([g("ohne", null), g("mit", 200)]);
    expect(out.map((x) => x.stopName)).toEqual(["mit", "ohne"]);
  });
});
