import { describe, it, expect } from "vitest";
import tripOk from "@/efa/__fixtures__/trip.ok.json";
import tripNext from "@/efa/__fixtures__/trip.next.json";
import vinschgau from "@/efa/__fixtures__/trip.vinschgau.json";
import { mapConnections } from "../trip";

describe("mapConnections", () => {
  const connections = mapConnections(tripOk);

  it("maps every trip of the fixture", () => {
    expect(connections.length).toBe(4);
  });

  it("carries the trip key and line stateless for the companion", () => {
    const leg = connections[0].legs[0];
    // EFA legt beides nur unter `mode.diva` ab; ohne sie kann der
    // Fahrtbegleiter den Verlauf der Etappe nicht nachladen.
    expect(leg.tripKey).toBe("5");
    expect(leg.lineStateless).toBe("apb:03200:S:H:26a");
  });

  it("derives departure, arrival and duration", () => {
    const first = connections[0];
    expect(first.depart).toMatch(/^\d{2}:\d{2}$/);
    expect(first.arrive).toMatch(/^\d{2}:\d{2}$/);
    expect(first.duration).toMatch(/^\d{2}:\d{2}$/);
  });

  it("exposes intermediate stops without the endpoints", () => {
    const leg = connections[0].legs[0];
    expect(leg.intermediateStops.map((s) => s.name)).not.toContain(leg.departure?.name);
    expect(leg.intermediateStops.map((s) => s.name)).not.toContain(leg.arrival?.name);
  });

  it("counts only the changes between rides (walk legs do not count)", () => {
    for (const c of connections) {
      const rides = c.legs.filter((leg) => leg.modeType !== "99" && leg.modeType !== "100");
      expect(c.interchange).toBe(Math.max(0, rides.length - 1));
    }
  });

  it("never claims punctuality without realtime data", () => {
    for (const c of connections) {
      for (const leg of c.legs) {
        for (const point of [leg.departure, leg.arrival]) {
          if (!point) continue;
          if (!point.realtime) expect(point.punctuality).toEqual({ kind: "unknown" });
        }
      }
    }
  });

  it("maps the paging fixture too", () => {
    expect(mapConnections(tripNext).length).toBeGreaterThan(0);
  });
});

/**
 * Vinschgaubahn (Linie 250), gemessen 25.12.26 Mals -> Meran: EFA legt die
 * Liniennummer in `mode.symbol` ("250") und die Gattung in `mode.trainType`
 * ("R"). Mit dem rohen `symbol` stand im Badge "250 7038".
 */
describe("mapConnections: Linie 250 (Vinschgaubahn)", () => {
  const [verbindung] = mapConnections(vinschgau as never);
  const leg = verbindung.legs[0];

  it("nimmt die Zugnummer als Linie", () => {
    expect(leg.line).toBe("7038");
  });

  it("nimmt die Gattung aus trainType statt aus dem symbol", () => {
    expect(leg.symbol).toBe("R");
    expect(leg.product).toBe("Regionalzug");
  });
});

/**
 * Fusswege tragen keine Haltestellen. Gemessen an Reischach -> Kartenpunkt
 * (27.10.): EFA liefert im Fussweg eine `stopSeq` mit Start und Ziel, und weil
 * das Ziel ueber eine Koordinate statt eine Haltestelle kam, hiess der Punkt
 * anders als `arrival`. Der Vergleich ueber den Namen griff deshalb nicht, und
 * der Startpunkt stand als „Zwischenhalt" im Fussweg.
 */
describe("mapConnections: Fußwege", () => {
  it("gibt Fusswegen keine Zwischenhalte", () => {
    const fussweg = {
      trip: [
        {
          leg: [
            {
              points: [
                { point: { name: "Vill", ref: { id: "66000649", coords: "11.278220,46.323149" }, dateTime: { time: "0611" } } },
                { point: { name: "Via Cavalese 19", ref: { coords: "11.280630,46.318934" }, dateTime: { time: "0620" } } },
              ],
              mode: { type: "100", product: "Fussweg" },
              timeMinute: 9,
              stopSeq: [
                { name: "Vill", ref: { id: "66000649", coords: "11.278220,46.323149" } },
                { name: "Neumarkt, Cavalesestraße - Via Cavalese 19", ref: { id: "99999998", coords: "11.280630,46.318934" } },
              ],
              path: "11.278219,46.323113 11.280630,46.318934",
            },
          ],
        },
      ],
    };
    const [verbindung] = mapConnections(fussweg as never);
    const leg = verbindung.legs[0];
    expect(leg.modeType).toBe("100");
    expect(leg.intermediateStops).toEqual([]);
  });

  /*
    „2× umsteigen" bei Fussweg → Zug → Fussweg (gemeldet 17.12., Obervintl →
    Bozen): Fusswege sind kein Umstieg, nur der Wechsel zwischen zwei Fahrten
    zaehlt.
  */
  const kette = (typen: string[]) => ({
    trip: [
      {
        leg: typen.map((typ, index) => ({
          points: [
            { point: { name: `Halt ${index}`, ref: { id: String(index) }, dateTime: { time: "1000" } } },
            { point: { name: `Halt ${index + 1}`, ref: { id: String(index + 1) }, dateTime: { time: "1010" } } },
          ],
          mode: { type: typ, number: typ === "6" ? "R 1" : "401", product: "Zug" },
          timeMinute: 10,
        })),
      },
    ],
  });

  it("Fussweg vor und nach der Fahrt ist kein Umstieg", () => {
    const [verbindung] = mapConnections(kette(["100", "6", "100"]) as never);
    expect(verbindung.legs).toHaveLength(3);
    expect(verbindung.interchange).toBe(0);
  });

  it("Fussweg zwischen zwei Fahrten zaehlt einmal", () => {
    const [verbindung] = mapConnections(kette(["6", "100", "3"]) as never);
    expect(verbindung.interchange).toBe(1);
  });
});
