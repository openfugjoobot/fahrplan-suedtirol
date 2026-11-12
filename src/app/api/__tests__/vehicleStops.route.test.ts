import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/server/usecases/vehicleStop", () => ({
  getVehicleStop: vi.fn(async (ref: string) =>
    ref.includes("2164") ? { name: "Eurac", place: "Bozen", gid: "it:22021:2164" } : null,
  ),
}));

import { GET } from "@/app/api/vehicle-stops/route";

function request(url: string) {
  return new NextRequest(new URL(url, "http://localhost"));
}

/**
 * `/api/vehicle-stops` — der Ref geht unverändert hinein, ein unbekannter
 * Halt ist 404 (und wird nicht lange gecacht).
 */
describe("GET /api/vehicle-stops", () => {
  it("liefert Name und Ort zum Ref", async () => {
    const response = await GET(
      request("/api/vehicle-stops?ref=it%3A22021%3A2164%3A0%3A2760&locale=de"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      stop: { name: "Eurac", place: "Bozen", gid: "it:22021:2164" },
    });
  });

  it("behaelt das Praefix-Segment im Ref", async () => {
    const { getVehicleStop } = await import("@/server/usecases/vehicleStop");
    await GET(
      request(
        "/api/vehicle-stops?ref=it%3Aapb%3AScheduledStopPoint%3Ait%3A22021%3A2164%3A0%3A2760",
      ),
    );
    expect(getVehicleStop).toHaveBeenCalledWith(
      "it:apb:ScheduledStopPoint:it:22021:2164:0:2760",
      expect.anything(),
    );
  });

  it("antwortet 404 ohne Treffer", async () => {
    const response = await GET(request("/api/vehicle-stops?ref=it%3A22021%3A9999%3A0%3A1"));
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBeNull();
  });

  it("lehnt einen leeren Ref ab", async () => {
    const response = await GET(request("/api/vehicle-stops?ref="));
    expect(response.status).toBe(400);
  });
});
