import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/server/usecases/mapPins", () => ({
  getMapPins: vi.fn(async () => [
    {
      id: "66002084",
      name: "Waltherplatz",
      place: "Bozen",
      coords: "11.354139,46.497877",
      distance: 69,
      mot: "5",
    },
  ]),
}));

import { GET } from "@/app/api/map-pins/route";
import { getMapPins } from "@/server/usecases/mapPins";

function request(url: string) {
  return new NextRequest(new URL(url, "http://localhost"));
}

/**
 * `/api/map-pins` — der Radius deckt seit 18.12. auch den Ueberblick unter z12
 * ab (fester 120-km-Kreis um Bozen, siehe `useMapStops`). Groessere Radien
 * nimmt EFA nicht sinnvoll an und werden weiter abgewiesen.
 */
describe("GET /api/map-pins", () => {
  it("nimmt den Ueberblick-Radius von 120 km an", async () => {
    const response = await GET(request("/api/map-pins?lat=46.4983&lon=11.3548&radius=120000&locale=de"));

    expect(response.status).toBe(200);
    const body = (await response.json()) as { pins: Array<{ id: string }> };
    expect(body.pins.map((pin) => pin.id)).toEqual(["66002084"]);
    expect(getMapPins).toHaveBeenCalledWith(46.4983, 11.3548, 120000, "de");
  });

  it("weist groessere Radien ab", async () => {
    const response = await GET(request("/api/map-pins?lat=46.4983&lon=11.3548&radius=250000"));
    expect(response.status).toBe(400);
  });
});
