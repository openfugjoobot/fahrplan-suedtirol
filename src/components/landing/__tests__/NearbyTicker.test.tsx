import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { NearbyTicker } from "../NearbyTicker";
import { withI18n } from "@/i18n/testing";
import type { DeparturesResult } from "@/domain/departure";

const ANTWORT: DeparturesResult = {
  stop: null,
  departures: [
    {
      stopName: "Bozen, Waltherplatz",
      stopId: "66000468",
      distanceMeters: 88,
      walkMinutes: 1,
      line: "10A",
      product: "Bus",
      destination: "Ritten, Seilbahn",
      planned: "14:30",
      realtime: "14:32",
      punctuality: { kind: "known", delayMin: 2 },
      platform: "B",
      countdownMin: 2,
    },
    {
      stopName: "Bozen, Waltherplatz",
      stopId: "66000468",
      distanceMeters: 88,
      walkMinutes: 1,
      line: "131",
      product: "Bus",
      destination: "Meran",
      planned: "14:35",
      realtime: null,
      punctuality: { kind: "unknown" },
      platform: null,
      countdownMin: 5,
    },
    {
      stopName: "Bozen, Südtiroler Straße",
      stopId: "66000163",
      distanceMeters: 185,
      walkMinutes: 2,
      line: "5",
      product: "Bus",
      destination: "Firmian",
      planned: "14:40",
      realtime: null,
      punctuality: { kind: "unknown" },
      platform: "D",
      countdownMin: 10,
    },
  ],
};

function antwortOk(data: DeparturesResult = ANTWORT) {
  return { ok: true, status: 200, json: async () => data } as Response;
}

const ticker = () =>
  render(
    withI18n(<NearbyTicker locale="de" appHref="/de/fahrplan" pollMs={45_000} />, "de"),
  );

describe("NearbyTicker", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(antwortOk()));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    /* Der Sichtbarkeits-Stub aus dem Tab-Test darf nicht in andere Tests lecken. */
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
  });

  test("zeigt „In der Nähe“ als Tafel der App", async () => {
    ticker();
    await waitFor(() => expect(screen.getByText("10A")).toBeInTheDocument());
    // Kopf wie im App-Blatt.
    expect(screen.getByText("In der Nähe")).toBeInTheDocument();
    expect(screen.getByText("Abfahrten in der Nähe")).toBeInTheDocument();
    // Kein Beispielvermerk mehr — der Kopf ist der des App-Blattes.
    expect(screen.queryByText("Beispiel Bozen")).not.toBeInTheDocument();
    // Gruppenköpfe mit Entfernung und Gehminuten.
    expect(screen.getByText("Bozen, Waltherplatz")).toBeInTheDocument();
    expect(screen.getByText(/88 m/)).toBeInTheDocument();
    expect(screen.getByText("Bozen, Südtiroler Straße")).toBeInTheDocument();
    /*
      Keine nachgebaute Zeile: es sind die Abfahrtszeilen der App
      (`DepartureRow`, Merkmal `data-animate-row`), samt Verspätungs-Chip.
    */
    expect(document.querySelectorAll('[data-animate-row="departure"]')).toHaveLength(3);
    expect(screen.getByText("+2")).toBeInTheDocument();
    expect(screen.getByText("14:35")).toBeInTheDocument();
    expect(screen.queryByText(/pünktlich/i)).not.toBeInTheDocument();

    // Umkreissuche wie die App: Koordinate und Radius, kein fester Halt.
    const aufruf = String(
      (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] ?? "",
    );
    expect(aufruf).toContain("coord=");
    expect(aufruf).toContain("radius=500");
  });

  test("faellt beim ersten Fehler auf Beispieldaten zurueck", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    ticker();
    await waitFor(() => expect(screen.getByText("Beispieldaten")).toBeInTheDocument());
    // Die Tafel bleibt gefuellt: vier Beispielzeilen in zwei Gruppen.
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByText("Keine Echtzeit — der Fahrplan-Server antwortet nicht.")).toBeInTheDocument();
  });

  test("behauptet vor der ersten Antwort keine Frische", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    ticker();
    /* Ohne Daten zeigt die Tafel das Ladeskelett der App, keine Frische-Lüge. */
    expect(screen.getByRole("status", { name: "Abfahrten werden geladen" })).toBeInTheDocument();
    expect(screen.queryByText(/aktualisiert/)).not.toBeInTheDocument();
  });

  test("behaelt echte Zeilen bei spaeterem Ausfall und nennt sie nicht Beispiel", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    const abruf = vi
      .fn()
      .mockResolvedValueOnce(antwortOk())
      .mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", abruf);
    render(
      withI18n(<NearbyTicker locale="de" appHref="/de/fahrplan" pollMs={45_000} />, "de"),
    );
    await act(async () => {});
    expect(screen.getByText("10A")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(screen.getByText("10A")).toBeInTheDocument();
    // Alte echte Zeilen sind alt, nicht erfunden: kein Beispiel-Badge.
    expect(screen.queryByText("Beispieldaten")).not.toBeInTheDocument();
    expect(screen.getByText("Keine Echtzeit — der Fahrplan-Server antwortet nicht.")).toBeInTheDocument();
  });

  test("pausiert das Polling bei verstecktem Tab", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    let sichtbar = "visible";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => sichtbar,
    });
    const abruf = vi.fn().mockResolvedValue(antwortOk());
    vi.stubGlobal("fetch", abruf);
    render(
      withI18n(<NearbyTicker locale="de" appHref="/de/fahrplan" pollMs={45_000} />, "de"),
    );
    await act(async () => {});
    expect(abruf).toHaveBeenCalledTimes(1);

    sichtbar = "hidden";
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });
    expect(abruf).toHaveBeenCalledTimes(1);

    sichtbar = "visible";
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(abruf).toHaveBeenCalledTimes(2);
  });

  test("raeumt den Takt beim Unmount ab", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    const abruf = vi.fn().mockResolvedValue(antwortOk());
    vi.stubGlobal("fetch", abruf);
    const { unmount } = render(
      withI18n(<NearbyTicker locale="de" appHref="/de/fahrplan" pollMs={45_000} />, "de"),
    );
    await act(async () => {});
    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });
    expect(abruf).toHaveBeenCalledTimes(1);
  });
});
