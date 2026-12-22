import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SchnellwahlPreview } from "../SchnellwahlPreview";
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
  ],
};

const OK = { ok: true, status: 200, json: async () => ANTWORT } as Response;

/** Alle fuenf Ringhalte als Knoepfe (die Mitte ist Deko, kein Knopf). */
const knoten = () => screen.getAllByRole("button", { name: /^Bahnhof / });

describe("SchnellwahlPreview", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(OK));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  test("zeigt fuenf Halte als Ring-Knoepfe", () => {
    render(withI18n(<SchnellwahlPreview locale="de" />, "de"));
    expect(knoten()).toHaveLength(5);
    expect(screen.getByText("Tippe einen Kreis an.")).toBeInTheDocument();
  });

  test("wandert im Takt von Kreis zu Kreis", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    render(withI18n(<SchnellwahlPreview locale="de" />, "de"));
    const alle = knoten();
    expect(alle[0]).toHaveAttribute("data-active", "true");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2400);
    });
    expect(knoten()[1]).toHaveAttribute("data-active", "true");
    expect(knoten()[0]).toHaveAttribute("data-active", "false");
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
    render(withI18n(<SchnellwahlPreview locale="de" />, "de"));
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(knoten()[0]).toHaveAttribute("data-active", "true");
    expect(knoten()[1]).toHaveAttribute("data-active", "false");
  });

  test("holt beim Antippen die echten Abfahrten des Halts", async () => {
    render(withI18n(<SchnellwahlPreview locale="de" />, "de"));
    fireEvent.click(knoten()[0]!);
    await waitFor(() => expect(screen.getByText("10A")).toBeInTheDocument());
    expect(screen.getByText("Ritten, Seilbahn")).toBeInTheDocument();
    // Die Adresse traegt die Haltestelle der Schnellwahl, nicht irgendeine.
    const aufruf = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as string;
    expect(aufruf).toContain("stop=66000468");
  });

  test("sagt es, wenn der Halt gerade keine Echtzeit hat", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    render(withI18n(<SchnellwahlPreview locale="de" />, "de"));
    fireEvent.click(knoten()[0]!);
    await waitFor(() =>
      expect(screen.getByText("Für diesen Halt gibt es gerade keine Echtzeit.")).toBeInTheDocument(),
    );
  });

  test("schliesst die Vorschau mit Escape", async () => {
    render(withI18n(<SchnellwahlPreview locale="de" />, "de"));
    fireEvent.click(knoten()[0]!);
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("gibt den Fokus nach dem Schliessen an den Kreis zurueck", async () => {
    render(withI18n(<SchnellwahlPreview locale="de" />, "de"));
    const erster = knoten()[0]!;
    fireEvent.click(erster);
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(erster));
  });
});
