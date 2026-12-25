import { afterEach, describe, expect, it, vi } from "vitest";

import { DRUSUSALLEE_ID } from "../liveDepartures";
import {
  DEMO_ROUTE,
  demoRouteHolen,
  ersterTreffer,
  ersteVerbindung,
  halteIds,
} from "../demoRoute";

/**
 * Die Beispielverbindung auf der Landing-Karte.
 * Sie wird bei jedem Seitenaufruf neu berechnet (`/api/connections`) und nur
 * gezeichnet — die Karte bleibt ohne Aktionen. Die Antwort ist bereits die
 * `Connection` der App; getestet wird, dass sie unverändert durchgereicht
 * wird, und was passiert, wenn die Antwort leer oder kaputt ist.
 */

describe("ersteVerbindung", () => {
  it("nimmt die erste Verbindung der Antwort", () => {
    const verbindung = { legs: [{ path: "11.35,46.49 11.36,46.50" }] };
    expect(ersteVerbindung({ connections: [verbindung] })).toBe(verbindung);
  });

  it("liefert null, wenn keine brauchbare Verbindung da ist", () => {
    expect(ersteVerbindung({ connections: [] })).toBeNull();
    expect(ersteVerbindung({})).toBeNull();
    expect(ersteVerbindung(null)).toBeNull();
    expect(ersteVerbindung({ connections: [{ legs: [] }] })).toBeNull();
    expect(ersteVerbindung({ connections: [{}] })).toBeNull();
  });
});

describe("halteIds", () => {
  it("sammelt Abfahrt, Ankunft und Zwischenhalte ohne Doppelungen", () => {
    const connection = {
      legs: [
        {
          departure: { id: "66000468" },
          arrival: { id: "66002084" },
          intermediateStops: [{ id: "66002099" }, { id: "66002084" }],
        },
        { departure: { id: "66002084" }, arrival: { id: "66002202" }, intermediateStops: [] },
      ],
    };
    expect(halteIds(connection as never)).toEqual(["66000468", "66002084", "66002099", "66002202"]);
  });

  it("laesst Halte ohne ID weg und vertraegt null", () => {
    expect(halteIds(null)).toEqual([]);
    expect(halteIds({ legs: [{ departure: { name: "ohne id" }, arrival: null }] } as never)).toEqual([]);
  });
});

describe("demoRouteHolen", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reicht die erste Verbindung der API unveraendert durch", async () => {
    const verbindung = { legs: [{ path: "11.35,46.49 11.36,46.50" }] };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ connections: [verbindung] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(demoRouteHolen("de")).resolves.toBe(verbindung);
    /* Die IDs sind gepinnt — es braucht nur die Verbindungsanfrage. */
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String((fetchMock.mock.calls[0] as unknown[] | undefined)?.[0])).toContain("/api/connections");
  });

  it("liefert null, wenn die Anfrage scheitert oder leer bleibt", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    await expect(demoRouteHolen("de")).resolves.toBeNull();

    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ connections: [] }) })));
    await expect(demoRouteHolen("it")).resolves.toBeNull();

    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    await expect(demoRouteHolen("en")).resolves.toBeNull();
  });
});

describe("ersterTreffer", () => {
  it("nimmt die Haltestelle, die der Name am besten trifft", () => {
    /* EFA sortiert nach Relevanz, aber nicht immer ist Platz 1 der Bahnhof:
       „Bahnhof Bozen" liefert zuerst „Bahnhof Bozen" (richtig), „Bolzano
       Gericht" liefert „Gericht" erst nach Straßen. */
    expect(
      ersterTreffer(
        [
          { id: "66002090", name: "Via Defregger" },
          { id: "66002099", name: "Gericht" },
        ],
        "Bolzano Gericht",
      ),
    ).toBe("66002099");
  });

  it("nimmt sonst den ersten Treffer", () => {
    expect(ersterTreffer([{ id: "66001234", name: "Irgendwas" }])).toBe("66001234");
    expect(ersterTreffer([])).toBeNull();
  });
});

describe("DEMO_ROUTE", () => {
  /*
    Die Beispielstrecke ist Inhalt, nicht Technik: aendert jemand das Ziel,
    soll das hier sichtbar auffallen und nicht still auf der Seite landen.
  */
  it("faehrt von Bozen Bahnhof zur Drususallee", () => {
    expect(DEMO_ROUTE.von).toBe("Bahnhof Bozen");
    expect(DEMO_ROUTE.nach).toBe("Drususallee");
    /*
      Ziel ist die Straße, kein Halt: einen Halt „Drususallee" gibt es nicht,
      die nächsten heißen Feuerwehr und Walter-Tobagi-Weg. EFA löst die
      Straßen-ID als Start/Ziel auf (geprüft 25.12.).
    */
    expect(DEMO_ROUTE.nachId).toBe(DRUSUSALLEE_ID);
    expect(DEMO_ROUTE.nachId.startsWith("streetID:")).toBe(true);
    expect(DEMO_ROUTE.vonId).toBe("66000468");
  });
});
