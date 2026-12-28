import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/server/usecases/mapPins", () => ({
  getPlatforms: vi.fn(async () => [{ name: "1", track: "1" }]),
}));

import { GET } from "@/app/api/stops/[id]/platforms/route";
import { getPlatforms } from "@/server/usecases/mapPins";

function request(url: string) {
  return new NextRequest(new URL(url, "http://localhost"));
}

function call(id: string) {
  return GET(request(`/api/stops/${encodeURIComponent(id)}/platforms?locale=de`), {
    params: Promise.resolve({ id }),
  });
}

/**
 * `/api/stops/[id]/platforms` — die ID kam vorher ungeprueft aus dem Pfad und
 * ging so in den Cache-Schluessel und in die EFA-Anfrage. Jede neue ID war ein
 * neuer Schluessel und ein neuer Aufruf beim Backend.
 */
describe("GET /api/stops/[id]/platforms", () => {
  it("nimmt eine EFA-Haltestellen-ID an", async () => {
    const response = await call("it:22021:1391:0:7939");

    expect(response.status).toBe(200);
    expect(getPlatforms).toHaveBeenCalledWith("it:22021:1391:0:7939", "de");
  });

  it("weist eine ueberlange ID ab, ohne EFA zu fragen", async () => {
    vi.mocked(getPlatforms).mockClear();

    const response = await call("6".repeat(65));

    expect(response.status).toBe(400);
    expect(getPlatforms).not.toHaveBeenCalled();
  });

  it("weist Zeichen ab, die keine ID sind", async () => {
    vi.mocked(getPlatforms).mockClear();

    const response = await call("../../etc/passwd");

    expect(response.status).toBe(400);
    expect(getPlatforms).not.toHaveBeenCalled();
  });
});
