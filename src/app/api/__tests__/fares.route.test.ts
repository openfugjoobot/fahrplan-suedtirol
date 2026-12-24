import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { EfaTimeout, EfaUnavailable } from "@/efa/errors";

/* `vi.mock` wird nach oben gezogen — die Attrappe muss deshalb mit `hoisted` entstehen. */
const { getFares } = vi.hoisted(() => ({
  getFares: vi.fn(async () => ({
    tickets: [
      { name: "Einzelfahrschein", sku: "s1", price: { value: 1.5, currency: "EUR" }, kind: "single" },
    ],
    originZone: "101",
    destinationZone: "105",
  })),
}));

vi.mock("@/server/usecases/fares", () => ({ getFares }));

import { GET } from "@/app/api/fares/route";

function request(url: string) {
  return new NextRequest(new URL(url, "http://localhost"));
}

const gueltig = "/api/fares?from=66000468&to=66000210&date=20261222&time=0730&index=1&locale=de";

/**
 * `/api/fares` — die Route bleibt duenn: Parameter pruefen, einen Use-Case
 * rufen, cachen. Die Verbindung selbst holt der Use-Case (aus dem Cache), sie
 * wandert nicht als JSON durch die URL.
 */
describe("GET /api/fares", () => {
  beforeEach(() => {
    getFares.mockClear();
  });

  it("reicht die Parameter an den Use-Case und liefert die Preise", async () => {
    const response = await GET(request(gueltig));

    expect(response.status).toBe(200);
    expect(getFares).toHaveBeenCalledWith({
      from: "66000468",
      to: "66000210",
      via: null,
      date: "20261222",
      time: "0730",
      arrival: false,
      index: 1,
      locale: "de",
      options: { modes: undefined },
    });
    const body = (await response.json()) as { tickets: Array<{ name: string }> };
    expect(body.tickets[0].name).toBe("Einzelfahrschein");
  });

  it("uebersetzt arrival=1 in einen Wahrheitswert", async () => {
    await GET(request(`${gueltig}&arrival=1`));
    expect(getFares).toHaveBeenCalledWith(expect.objectContaining({ arrival: true }));
  });

  /*
    Die Preissuche holt die Verbindungsliste erneut. Ohne dieselben Filter
    zeigt `index` auf eine andere Fahrt und der Preis gehoert zu ihr.
  */
  it("reicht die Suchoptionen mit durch", async () => {
    await GET(
      request(`${gueltig}&via=66000123&routeType=leastwalking&maxChanges=1&wheelchair=1&bikeTakeAlong=true&modes=bus`),
    );

    expect(getFares).toHaveBeenCalledWith(
      expect.objectContaining({
        via: "66000123",
        options: {
          routeType: "leastwalking",
          maxChanges: 1,
          wheelchair: true,
          bikeTakeAlong: true,
          modes: ["bus"],
        },
      }),
    );
  });

  it("nimmt den Index ohne Angabe als 0", async () => {
    await GET(request("/api/fares?from=a&to=b&date=20261222&time=0730"));
    expect(getFares).toHaveBeenCalledWith(expect.objectContaining({ index: 0 }));
  });

  it("weist kaputte Parameter ab, bevor der Use-Case laeuft", async () => {
    // EFA-Format ist YYYYMMDD und HHMM; „22.12.2026" kommt hier nicht durch.
    const response = await GET(request("/api/fares?from=a&to=b&date=22.12.2026&time=07:30"));
    expect(response.status).toBe(400);
    expect(getFares).not.toHaveBeenCalled();
  });

  it("meldet einen nicht erreichbaren EFA-Server als 502", async () => {
    getFares.mockRejectedValueOnce(new EfaUnavailable());
    const response = await GET(request(gueltig));
    expect(response.status).toBe(502);
    const body = (await response.json()) as { code: string };
    expect(body.code).toBe("efa_unavailable");
  });

  it("meldet eine Zeitueberschreitung als 504, nicht als 502", async () => {
    // Die Unterscheidung hilft beim Betrieb: EFA langsam vs. EFA weg.
    getFares.mockRejectedValueOnce(new EfaTimeout(8000));
    const response = await GET(request(gueltig));
    expect(response.status).toBe(504);
  });

  it("meldet einen unerwarteten Fehler als 500", async () => {
    getFares.mockRejectedValueOnce(new Error("irgendwas"));
    const response = await GET(request(gueltig));
    expect(response.status).toBe(500);
  });
});
