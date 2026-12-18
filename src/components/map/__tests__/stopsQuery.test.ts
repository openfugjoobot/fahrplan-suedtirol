import { afterEach, describe, expect, test, vi } from "vitest";
import {
  STOPS_OVERVIEW_CENTER,
  STOPS_OVERVIEW_RADIUS_M,
  loadStopsInBounds,
  stopsQuery,
  type Bounds,
} from "../useMapStops";

const bozen: Bounds = { minLat: 46.46, minLon: 11.30, maxLat: 46.53, maxLon: 11.42 };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("stopsQuery", () => {
  test("laedt unter z10 gar nichts", () => {
    expect(stopsQuery(bozen, 9)).toBeNull();
  });

  test("nutzt zwischen z10 und z11 immer denselben Ueberblick", () => {
    const erwartet = { ...STOPS_OVERVIEW_CENTER, radius: STOPS_OVERVIEW_RADIUS_M };
    expect(stopsQuery(bozen, 10)).toEqual(erwartet);
    /* Ein anderer Ausschnitt und eine andere Stufe ergeben dieselbe Anfrage:
       nur so trifft der Client-Cache beim Herauszoomen und Verschieben. */
    expect(stopsQuery({ minLat: 45, minLon: 10, maxLat: 47.5, maxLon: 13 }, 10)).toEqual(erwartet);
    expect(stopsQuery(bozen, 11.9)).toEqual(erwartet);
  });

  test("laedt ab z12 wieder den Ausschnitt", () => {
    const query = stopsQuery(bozen, 12);
    expect(query).not.toBeNull();
    expect(query?.radius).not.toBe(STOPS_OVERVIEW_RADIUS_M);
    const latMid = (bozen.minLat + bozen.maxLat) / 2;
    const lonMid = (bozen.minLon + bozen.maxLon) / 2;
    expect(query?.lat).toBeCloseTo(latMid, 6);
    expect(query?.lon).toBeCloseTo(lonMid, 6);
  });
});

describe("loadStopsInBounds", () => {
  test("fragt im Ueberblick mit 120 km um Bozen", async () => {
    let angefragt = "";
    const fetchMock = vi.fn(async (url: string) => {
      angefragt = url;
      return { ok: true, json: async () => ({ pins: [] }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    await loadStopsInBounds(bozen, 10, "de");

    const url = new URL(angefragt, "http://localhost");
    expect(url.pathname).toBe("/api/map-pins");
    expect(url.searchParams.get("lat")).toBe(STOPS_OVERVIEW_CENTER.lat.toFixed(5));
    expect(url.searchParams.get("lon")).toBe(STOPS_OVERVIEW_CENTER.lon.toFixed(5));
    expect(url.searchParams.get("radius")).toBe(String(STOPS_OVERVIEW_RADIUS_M));
    expect(url.searchParams.get("locale")).toBe("de");
  });

  test("fragt unter z10 nicht an", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await loadStopsInBounds(bozen, 9, "de")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
