import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SchnellwahlPreview } from "../SchnellwahlPreview";
import { withI18n } from "@/i18n/testing";
import type { DeparturesResult } from "@/domain/departure";

const ANTWORT: DeparturesResult = {
  stop: "Bozen, Bahnhof Bozen",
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
  ],
};

const OK = { ok: true, status: 200, json: async () => ANTWORT } as Response;

const seite = () =>
  render(withI18n(<SchnellwahlPreview locale="de" appHref="/de/fahrplan" />, "de"));

/** Die fuenf Halte tragen den App-Namen „Ort, Haltestelle". */
const knoten = () => screen.getAllByRole("button", { name: /, Bahnhof / });

describe("SchnellwahlPreview", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(OK));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  test("zeichnet den Ring mit den Kreisen der App", () => {
    const { container } = seite();
    /*
      Dieselben Kreise wie in der Auskunft (`RingNode`): runde Knoepfe mit
      Haltestellen-Symbol, Name und Ort — keine nachgebauten Pillen.
    */
    expect(container.querySelectorAll(".ring-node [data-ring-id], [data-ring-id]").length).toBeGreaterThanOrEqual(5);
    expect(knoten()).toHaveLength(5);
    // Die Mitte ist der eigene Standort, wie in der App.
    expect(screen.getByText("Dein Standort")).toBeInTheDocument();
    // Die Lupe fuehrt in die Auskunft (dort sucht man wirklich).
    const suche = screen.getByRole("link", { name: "Ort suchen" });
    expect(suche).toHaveAttribute("href", "/de/fahrplan");
    expect(screen.getByText("Suchen")).toBeInTheDocument();
  });

  test("wandert im Takt von Kreis zu Kreis", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    const { container } = seite();
    const meran = container.querySelector('[data-ring-id="66000210"]');
    const bozen = container.querySelector('[data-ring-id="66000468"]');
    expect(bozen).toHaveAttribute("data-selected", "1");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2400);
    });
    expect(meran).toHaveAttribute("data-selected", "1");
    expect(bozen).not.toHaveAttribute("data-selected");
  });

  test("steht bei reduzierter Bewegung still", () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      media: "",
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
    vi.useFakeTimers();
    const { container } = seite();
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(container.querySelector('[data-ring-id="66000468"]')).toHaveAttribute("data-selected", "1");
    expect(container.querySelector('[data-ring-id="66000210"]')).not.toHaveAttribute("data-selected");
  });

  test("holt die Ortsnamen der Halte in der Sprache des Abschnitts", async () => {
    const namen: Record<string, string> = {
      "66000468": "Bolzano, Stazione di Bolzano",
      "66000210": "Merano, Stazione di Merano",
      "66000998": "Bressanone, Stazione di Bressanone",
      "66001194": "Brunico, Stazione di Brunico",
      "66000102": "Silandro, Stazione di Silandro",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () => ({
          stop: namen[new URL(url, "http://x").searchParams.get("stop") ?? ""] ?? null,
          departures: [],
        }),
      })),
    );
    render(withI18n(<SchnellwahlPreview locale="it" appHref="/it/orari" />, "it"));
    /*
      Die Namen kommen aus EFA (hier gemockt), nicht aus einer deutschen
      Konstante — sonst staende auf /it/landing „Bahnhof Meran" statt
      „Stazione di Merano".
    */
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Stazione di Merano/ })).toBeInTheDocument(),
    );
  });

  test("holt beim Antippen die echten Abfahrten des Halts", async () => {
    seite();
    fireEvent.click(knoten()[0]!);
    await waitFor(() => expect(screen.getByText("10A")).toBeInTheDocument());
    expect(screen.getByText("Ritten, Seilbahn")).toBeInTheDocument();
    // Die Adresse traegt die Haltestelle der Schnellwahl, nicht irgendeine.
    const aufrufe = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => String(call[0]),
    );
    expect(aufrufe.some((url) => url.includes("stop=66000468"))).toBe(true);
  });

  test("sagt es, wenn der Halt gerade keine Echtzeit hat", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    seite();
    fireEvent.click(knoten()[0]!);
    await waitFor(() =>
      expect(screen.getByText("Für diesen Halt gibt es gerade keine Echtzeit.")).toBeInTheDocument(),
    );
  });

  test("schliesst die Vorschau mit Escape", async () => {
    seite();
    fireEvent.click(knoten()[0]!);
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("schliesst die Vorschau bei einem Tipp daneben", async () => {
    seite();
    fireEvent.click(knoten()[0]!);
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("gibt den Fokus nach dem Schliessen an den Kreis zurueck", async () => {
    seite();
    const erster = knoten()[0]!;
    fireEvent.click(erster);
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(erster));
  });
});
