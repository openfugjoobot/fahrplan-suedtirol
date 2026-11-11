import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/server/usecases/vehicles", () => ({
  getVehicles: vi.fn(async () => [
    {
      id: "a",
      line: "313",
      direction: "Pflersch",
      operator: "RAI",
      vehicleRef: "5318",
      lat: 46.9,
      lon: 11.4,
      delaySec: 30,
      nextStopRef: "it:22021:1391:0:7939",
      atStop: false,
      recordedAt: "2026-11-11T18:10:42Z",
      train: false,
    },
  ]),
}));

import { GET } from "@/app/api/vehicles/route";

function request(url: string) {
  return new NextRequest(new URL(url, "http://localhost"));
}

/**
 * `/api/vehicles` — 5-s-Daten dürfen nie aus einem Cache kommen.
 */
describe("GET /api/vehicles", () => {
  it("liefert Fahrzeuge ohne Cache", async () => {
    const response = await GET(request("/api/vehicles?locale=de"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = (await response.json()) as { vehicles: Array<{ id: string }> };
    expect(body.vehicles.map((v) => v.id)).toEqual(["a"]);
  });

  it("nimmt eine unbekannte Sprache ohne Fehler", async () => {
    const response = await GET(request("/api/vehicles?locale=xx"));
    expect(response.status).toBe(200);
  });
});
