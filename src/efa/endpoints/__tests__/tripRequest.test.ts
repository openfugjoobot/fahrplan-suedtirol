import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchConnections } from "../tripRequest";
import { EfaUnavailable } from "@/efa/errors";

/*
  EFA antwortet auf eine abgelehnte oder verschluckte Anfrage mit HTTP 200 und
  leerer Liste, ohne die Orte aufzuloesen. Diese Datei haelt fest, dass das
  nicht als „keine Verbindungen" durchgeht.
*/

afterEach(() => vi.unstubAllGlobals());

function stubBody(body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })),
  );
}

const input = {
  from: "Bahnhof Bozen",
  to: "Bahnhof Meran",
  date: "20261228",
  time: "2022",
  arrival: false,
};

const ort = (name: string) => ({ name, points: { point: [{ name }] } });

async function fehlerVon(body: unknown): Promise<EfaUnavailable> {
  stubBody(body);
  const fehler = await fetchConnections(input).then(
    () => null,
    (error: unknown) => error,
  );
  expect(fehler).toBeInstanceOf(EfaUnavailable);
  return fehler as EfaUnavailable;
}

describe("fetchConnections", () => {
  it("liefert eine leere Liste, wenn die Orte aufgeloest sind", async () => {
    stubBody({ origin: ort("Bozen, Bahnhof"), destination: ort("Meran, Bahnhof"), trips: null });

    const result = await fetchConnections(input);

    expect(result.connections).toEqual([]);
    expect(result.origin).toBe("Bozen, Bahnhof");
    expect(result.destination).toBe("Meran, Bahnhof");
  });

  it("wirft, wenn EFA die Orte nicht aufloest", async () => {
    /*
      Genau diese Antwort kam am 28.12. aus dem Nichts zurueck, waehrend
      dieselbe Suche eine Minute spaeter fuenf Verbindungen lieferte.
    */
    const fehler = await fehlerVon({ origin: null, destination: null, trips: null });

    expect(fehler.detail).toBe("EFA hat die Orte nicht aufgeloest");
  });

  it("wirft, wenn nur eine Seite fehlt", async () => {
    await fehlerVon({ origin: null, destination: ort("Meran, Bahnhof"), trips: null });
  });
});
