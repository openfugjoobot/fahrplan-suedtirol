import { describe, expect, test } from "vitest";
import type * as ml from "maplibre-gl";

import {
  SOURCE_ENDPOINTS,
  SOURCE_ROUTE,
  SOURCE_TRIP_STOPS,
  applyConnection,
} from "../hooks/sources";

/** Karte, die nur die drei von `applyConnection` benutzten Quellen kennt. */
function fakeMap() {
  const data: Record<string, unknown> = {};
  const map = {
    getSource: (id: string) => ({
      setData: (next: unknown) => {
        data[id] = next;
      },
    }),
  } as unknown as ml.Map;
  return { map, data };
}

describe("applyConnection", () => {
  test("leert die Halte-Ebene, wenn die Verbindung verschwindet", () => {
    /*
      Die Halte der Verbindung und die einer laufenden Fahrt teilen sich
      `route-stops`. Ohne dieses Leeren blieben die Halte des Fahrtbegleiters
      nach dem Schliessen auf der Karte stehen (gemeldet 18.12.).
    */
    const { map, data } = fakeMap();

    applyConnection(map, null);

    expect(data[SOURCE_ROUTE]).toEqual({ type: "FeatureCollection", features: [] });
    expect(data[SOURCE_ENDPOINTS]).toEqual({ type: "FeatureCollection", features: [] });
    expect(data[SOURCE_TRIP_STOPS]).toEqual({ type: "FeatureCollection", features: [] });
  });
});
