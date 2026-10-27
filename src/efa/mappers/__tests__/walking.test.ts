import { describe, it, expect } from "vitest";
import { mapConnections } from "../trip";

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
});
