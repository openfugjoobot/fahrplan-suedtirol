import { afterEach, describe, expect, test, vi } from "vitest";
import { loadStopsInBounds, stopsQuery, type Bounds } from "../useMapStops";

const bozen: Bounds = { minLat: 46.46, minLon: 11.30, maxLat: 46.53, maxLon: 11.42 };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("stopsQuery", () => {
  test("laedt unter z11 gar nichts", () => {
    expect(stopsQuery(bozen, 10)).toBeNull();
    expect(stopsQuery(bozen, 10.9)).toBeNull();
  });

  test("laedt ab z11 den sichtbaren Ausschnitt", () => {
    const query = stopsQuery(bozen, 11);
    expect(query).not.toBeNull();
    expect(query?.radius).toBeGreaterThan(0);
    const latMid = (bozen.minLat + bozen.maxLat) / 2;
    const lonMid = (bozen.minLon + bozen.maxLon) / 2;
    expect(query?.lat).toBeCloseTo(latMid, 6);
    expect(query?.lon).toBeCloseTo(lonMid, 6);
  });
});

describe("loadStopsInBounds", () => {
  test("fragt ab z11 den Ausschnitt mit Vorlauf", async () => {
    let angefragt = "";
    const fetchMock = vi.fn(async (url: string) => {
      angefragt = url;
      return { ok: true, json: async () => ({ pins: [] }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    await loadStopsInBounds(bozen, 11, "de");

    const url = new URL(angefragt, "http://localhost");
    expect(url.pathname).toBe("/api/map-pins");
    expect(Number(url.searchParams.get("radius"))).toBeGreaterThan(0);
    /* Der Deckel liegt bei 120 km — die API nimmt keinen groesseren Kreis an. */
    expect(Number(url.searchParams.get("radius"))).toBeLessThanOrEqual(120_000);
    expect(url.searchParams.get("locale")).toBe("de");
  });

  test("fragt unter z11 nicht an", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await loadStopsInBounds(bozen, 10, "de")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
