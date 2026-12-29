import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchConnections } from "@/efa/endpoints/tripRequest";
import { fetchDepartures } from "@/efa/endpoints/dmRequest";
import { fetchVehicles } from "@/efa/endpoints/vehicles";
import { fetchStops } from "@/efa/endpoints/stopFinder";
import { forDisplay } from "@/domain/connection";

/*
  Vertrags-Fixtures: die API-Antwort, wie der native Client sie sieht.

  Die Plattformen duerfen nicht dieselben Annahmen doppelt treffen. Deshalb
  wird hier einmal aus den EFA-Fixtures die oeffentliche Antwort erzeugt und
  als Datei unter `contracts/fixtures/` festgehalten; Android prueft seinen
  Mapper gegen genau diese Dateien (`scripts/sync-contract-fixtures.mjs`).

  Fortschreiben: `npx vitest run -u src/efa/__tests__/contractFixtures.test.ts`
  — nur nach einer bewussten Vertragsaenderung, nie zum Gruenschreiben.
*/

const here = import.meta.dirname;

async function efaFixture(name: string): Promise<unknown> {
  return JSON.parse(await readFile(resolve(here, "..", "__fixtures__", name), "utf8"));
}

/** EFA antwortet auf genau eine Anfrage; der Stub liefert immer dieselbe Fixture. */
function stubEfa(body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    })),
  );
}

function fixturePath(name: string): string {
  return resolve(here, "../../../contracts/fixtures", name);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Vertrags-Fixtures", () => {
  it("Verbindungen", async () => {
    stubEfa(await efaFixture("trip.ok.json"));

    const result = await fetchConnections({
      from: "Bozen, Busbahnhof",
      to: "Meran, Therme",
      date: "20261222",
      time: "0730",
      arrival: false,
    });

    /*
      Die Fixture ist die oeffentliche Antwort — nicht der Mapper-Rohling.
      `forDisplay` entfernt `raw` und `itdFare`, die nur serverseitig fuer die
      Fahrpreisabfrage gebraucht werden. Ohne diesen Schritt stuende in der
      Vertragsdatei mehr, als die API je ausliefert.
    */
    await expect(`${JSON.stringify(forDisplay(result), null, 2)}\n`).toMatchFileSnapshot(
      fixturePath("connections.ok.json"),
    );
  });

  /*
    Die Haltestellensuche liefert die oeffentliche Antwortform `{ stops }` —
    genau so, wie `/api/stops` sie ausgibt (siehe `src/app/api/stops/route.ts`).
    Der native Client liest `kind` und `fullName` mit; beide stehen nicht in
    jeder Antwort, deshalb ist die Fixture hier die Referenz.
  */
  it("Haltestellen", async () => {
    stubEfa(await efaFixture("stopfinder.ok.json"));

    const stops = await fetchStops("Bahnhof", "de");

    await expect(`${JSON.stringify({ stops }, null, 2)}\n`).toMatchFileSnapshot(
      fixturePath("stops.ok.json"),
    );
  });

  it("Abfahrten", async () => {
    stubEfa(await efaFixture("dm.ok.json"));

    const result = await fetchDepartures("66000468", 10, { date: "20261018", time: "1140" });

    await expect(`${JSON.stringify(result, null, 2)}\n`).toMatchFileSnapshot(
      fixturePath("departures.ok.json"),
    );
  });

  it("Fahrzeugpositionen", async () => {
    stubEfa(await efaFixture("vehicles.ok.json"));

    const vehicles = await fetchVehicles();

    await expect(`${JSON.stringify({ vehicles }, null, 2)}\n`).toMatchFileSnapshot(
      fixturePath("vehicles.ok.json"),
    );
  });
});
