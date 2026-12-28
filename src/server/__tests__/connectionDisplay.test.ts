import { describe, expect, it } from "vitest";
import { forDisplay } from "@/domain/connection";
import type { Connection, ConnectionsResult, Leg } from "@/domain/connection";

function leg(overrides: Partial<Leg> = {}): Leg {
  return {
    line: "120",
    product: "Bus",
    destination: "Bozen",
    durationMin: 25,
    departure: null,
    arrival: null,
    intermediateStops: [],
    ...overrides,
  };
}

function connection(overrides: Partial<Connection> = {}): Connection {
  return {
    depart: "10:00",
    arrive: "10:25",
    duration: "00:25",
    interchange: 0,
    legs: [leg()],
    ...overrides,
  };
}

function result(connections: Connection[]): ConnectionsResult {
  return {
    origin: "Meran",
    destination: "Bozen",
    connections,
    warnings: [],
    session: null,
  };
}

describe("forDisplay", () => {
  it("entfernt die Roh-Etappe und den Tarifblock", () => {
    const roh = result([
      connection({
        itdFare: { trips: [{ gesamt: 1234 }] },
        legs: [
          leg({ path: "11.1,46.6 11.2,46.7", raw: { points: [{ ref: { id: "1" } }] } }),
          leg({ raw: { points: [] } }),
        ],
      }),
    ]);

    const client = forDisplay(roh);

    for (const verbindung of client.connections) {
      expect("itdFare" in verbindung).toBe(false);
      for (const etappe of verbindung.legs) {
        expect("raw" in etappe).toBe(false);
      }
    }
  });

  it("laesst alles stehen, was die Anzeige braucht", () => {
    const roh = result([
      connection({
        legs: [leg({ path: "11.1,46.6 11.2,46.7", tripKey: "de:120:1" })],
      }),
    ]);

    const client = forDisplay(roh);

    expect(client.connections[0]?.legs[0]?.path).toBe("11.1,46.6 11.2,46.7");
    expect(client.connections[0]?.legs[0]?.tripKey).toBe("de:120:1");
    expect(client.origin).toBe("Meran");
  });

  it("veraendert das Original nicht", () => {
    const roh = result([connection({ itdFare: { a: 1 }, legs: [leg({ raw: { b: 2 } })] })]);

    forDisplay(roh);

    expect(roh.connections[0]?.itdFare).toEqual({ a: 1 });
    expect(roh.connections[0]?.legs[0]?.raw).toEqual({ b: 2 });
  });
});
