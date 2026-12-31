import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { EfaTimeout, EfaUnavailable } from "@/efa/errors";
import type { ConnectionsResult } from "@/domain/connection";

/* `vi.mock` wird nach oben gezogen — die Attrappe muss deshalb mit `hoisted` entstehen. */
const { searchConnections } = vi.hoisted(() => ({
  searchConnections: vi.fn(async (): Promise<ConnectionsResult> => ({
    origin: "Branzoll, Reichsstraße 59",
    destination: "Meran, Bahnhof Meran",
    connections: [],
    warnings: [],
    session: null,
  })),
}));

vi.mock("@/server/usecases/connections", () => ({ searchConnections }));

import { GET } from "@/app/api/connections/route";

function request(url: string) {
  return new NextRequest(new URL(url, "http://localhost"));
}

/*
  Die Kennung einer Adresse aus der Haltestellensuche. EFA liefert sie als
  `stateless`-String; sie ist 127 Zeichen lang, nicht 8 wie eine Haltestellen-ID.
  Aus der echten Antwort von `XML_STOPFINDER_REQUEST` für „Reichsstraße 59“.
*/
const ADRESSE =
  "streetID:14:59:22021012:-1:Reichsstraße:Branzoll:Reichsstraße::Reichsstraße:39051:ANY:DIVA_SINGLEHOUSE:678304:358361:APBV:APB:0";

const gueltig = "/api/connections?locale=de&to=66000210&date=20261231&time=1200";

/**
 * `/api/connections` — Parameter prüfen, einen Use-Case rufen, cachen.
 *
 * Der Fall unten ist der Regressionstest für „Adresse suchen geht nicht“:
 * Start/Ziel tragen bei Adressen und Straßen EFAs langen `stateless`-String,
 * und eine zu enge Längengrenze wies jede Adresse mit 400 ab.
 */
describe("GET /api/connections", () => {
  beforeEach(() => {
    searchConnections.mockClear();
  });

  it("nimmt eine Adresse als Start an", async () => {
    const response = await GET(request(`${gueltig}&from=${encodeURIComponent(ADRESSE)}`));

    expect(response.status).toBe(200);
    expect(searchConnections).toHaveBeenCalledWith(
      expect.objectContaining({ from: ADRESSE, to: "66000210" }),
    );
  });

  it("nimmt eine Adresse auch als Umstieg an", async () => {
    const response = await GET(
      request(`${gueltig}&from=66000468&via=${encodeURIComponent(ADRESSE)}`),
    );

    expect(response.status).toBe(200);
    expect(searchConnections).toHaveBeenCalledWith(expect.objectContaining({ via: ADRESSE }));
  });

  it("weist einen ueberlangen Ort ab, bevor der Use-Case laeuft", async () => {
    const response = await GET(request(`${gueltig}&from=${"x".repeat(401)}`));

    expect(response.status).toBe(400);
    expect(searchConnections).not.toHaveBeenCalled();
  });

  it("meldet einen nicht erreichbaren EFA-Server als 502", async () => {
    searchConnections.mockRejectedValueOnce(new EfaUnavailable());
    const response = await GET(request(`${gueltig}&from=66000468`));
    expect(response.status).toBe(502);
  });

  it("meldet eine Zeitueberschreitung als 504, nicht als 502", async () => {
    searchConnections.mockRejectedValueOnce(new EfaTimeout(8000));
    const response = await GET(request(`${gueltig}&from=66000468`));
    expect(response.status).toBe(504);
  });
});
