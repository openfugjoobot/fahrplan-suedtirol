import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { LiveTicker } from "../LiveTicker";
import { withI18n } from "@/i18n/testing";
import type { DeparturesResult } from "@/domain/departure";

const ANTWORT: DeparturesResult = {
  stop: "Bahnhof Bozen",
  departures: [
    {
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
      line: "131",
      product: "Bus",
      destination: "Meran",
      planned: "14:35",
      realtime: null,
      punctuality: { kind: "unknown" },
      platform: null,
      countdownMin: 5,
    },
  ],
};

function antwortOk(data: DeparturesResult = ANTWORT) {
  return { ok: true, status: 200, json: async () => data } as Response;
}

const ticker = () =>
  render(
    withI18n(
      <LiveTicker stopId="66000468" locale="de" appHref="/de/fahrplan" pollMs={45_000} />,
      "de",
    ),
  );

describe("LiveTicker", () => {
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

  test("zeigt die Abfahrten mit den Zeilen der App", async () => {
    ticker();
    await waitFor(() => expect(screen.getByText("10A")).toBeInTheDocument());
    expect(screen.getByText("Ritten, Seilbahn")).toBeInTheDocument();
    expect(screen.getByText("Bahnhof Bozen")).toBeInTheDocument();
    /*
      Keine nachgebaute Zeile: es sind die Abfahrtszeilen der App
      (`DepartureRow`, Merkmal `data-animate-row`), samt Verspaetungs-Chip.
    */
    expect(document.querySelectorAll('[data-animate-row="departure"]')).toHaveLength(2);
    expect(screen.getByText("+2")).toBeInTheDocument();
    // Ohne Echtzeit gilt die Planzeit; „puenktlich" steht nirgends (ADR 0004).
    expect(screen.getByText("14:35")).toBeInTheDocument();
    expect(screen.queryByText(/pünktlich/i)).not.toBeInTheDocument();
  });

  test("faellt beim ersten Fehler auf Beispieldaten zurueck", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    ticker();
    await waitFor(() => expect(screen.getByText("Beispieldaten")).toBeInTheDocument());
    // Die Karte bleibt gefuellt statt leer: drei Beispielzeilen.
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Keine Echtzeit — EFA antwortet gerade nicht.")).toBeInTheDocument();
  });

  test("behauptet vor der ersten Antwort keine Frische", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    ticker();
    expect(screen.getByText("Lade Abfahrten …")).toBeInTheDocument();
    // Ohne Daten keine „aktualisiert"-Luege und kein Frischezustand.
    expect(screen.queryByText(/aktualisiert vor/)).not.toBeInTheDocument();
  });

  test("behaelt echte Zeilen bei spaeterem Ausfall und nennt sie nicht Beispiel", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    const abruf = vi
      .fn()
      .mockResolvedValueOnce(antwortOk())
      .mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", abruf);
    render(
      withI18n(
        <LiveTicker stopId="66000468" locale="de" appHref="/de/fahrplan" pollMs={45_000} />,
        "de",
      ),
    );
    await act(async () => {});
    expect(screen.getByText("10A")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(screen.getByText("10A")).toBeInTheDocument();
    // Alte echte Zeilen sind alt, nicht erfunden: kein Beispiel-Badge.
    expect(screen.queryByText("Beispieldaten")).not.toBeInTheDocument();
    expect(screen.getByText("Keine Echtzeit — EFA antwortet gerade nicht.")).toBeInTheDocument();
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
      withI18n(
        <LiveTicker stopId="66000468" locale="de" appHref="/de/fahrplan" pollMs={45_000} />,
        "de",
      ),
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
      withI18n(
        <LiveTicker stopId="66000468" locale="de" appHref="/de/fahrplan" pollMs={45_000} />,
        "de",
      ),
    );
    await act(async () => {});
    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });
    expect(abruf).toHaveBeenCalledTimes(1);
  });
});
