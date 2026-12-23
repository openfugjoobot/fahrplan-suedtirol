import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { withI18n } from "@/i18n/testing";
import { emptyCounts } from "@/domain/journeyLog";
import { writeJourneyLog } from "@/lib/journeyStorage";
import { localNow } from "@/lib/zone";
import { JourneyBookDialog } from "../JourneyBookDialog";

describe("JourneyBookDialog", () => {
  beforeEach(() => window.localStorage.clear());

  it("zeigt den leeren Zustand mit Anleitung, Icon und 'Jetzt planen'", async () => {
    const onPlan = vi.fn();
    render(withI18n(<JourneyBookDialog onClose={() => {}} onPlan={onPlan} />));

    expect(screen.getByRole("dialog", { name: "Fahrtenbuch" })).toBeInTheDocument();
    // Wie Meldungen und Fahrtbegleiter: Blatt mit Ziehgriff statt Modal-Maske.
    expect(screen.getByTestId("drag-sheet")).toBeInTheDocument();
    // Der Griff ist rein dekorativ (Ziehen ist eine Zeigergeste).
    expect(screen.getByTestId("drag-handle")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Noch keine Fahrt eingetragen")).toBeInTheDocument();
    expect(screen.getByText(/Plane eine Verbindung und öffne sie/)).toBeInTheDocument();
    expect(screen.getByText(/Sobald du mit dem Fahrtbegleiter am Ziel ankommst/)).toBeInTheDocument();
    expect(screen.getByText(/Mit Standort erkennt der Begleiter/)).toBeInTheDocument();

    // Kein Titel-Symbol ueber der Ueberschrift; im Text steht nur das
    // Begleiter-Symbol ohne Beschriftung.
    const titel = screen.getByText("Noch keine Fahrt eingetragen");
    expect(titel.previousElementSibling).toBeNull();
    const hinweis = screen.getByText(/Plane eine Verbindung und öffne sie/).closest("p")!;
    const symbol = within(hinweis).getByRole("img", { name: "Fahrt begleiten" });
    expect(symbol.querySelector("svg")).not.toBeNull();
    expect(screen.queryByText("Fahrt begleiten")).toBeNull();

    const planButton = screen.getByRole("button", { name: "Jetzt planen" });
    expect(planButton).toBeInTheDocument();
    await userEvent.click(planButton);
    expect(onPlan).toHaveBeenCalledOnce();

    // Ohne Fahrt keine erfundenen Zahlen oder Abzeichen.
    expect(screen.queryByTestId("journey-stat-trips")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Abzeichen" })).toBeNull();
  });

  it("zeigt Bilanz, Abzeichen und letzte Fahrten aus dem Speicher", () => {
    const today = localNow().date;
    writeJourneyLog({
      version: 2,
      totalTrips: 3,
      entries: [
        {
          id: "plan-3",
          completedAt: 1_700_000_000_000,
          day: today,
          origin: "Bozen, Bahnhof",
          destination: "Meran, Bahnhof",
          lines: ["201", "202"],
          kinds: ["bus"],
          rides: 2,
        },
      ],
      days: [today],
      lines: ["201", "202"],
      kinds: ["bus"],
      counts: { ...emptyCounts(), transfer: 1, bus: 1 },
      badges: ["trips", "transfer", "bus"],
      lastUnlocked: null,
    });

    render(withI18n(<JourneyBookDialog onClose={() => {}} onPlan={() => {}} />));

    expect(screen.getByTestId("journey-stat-trips")).toHaveTextContent("3");
    expect(screen.getByTestId("journey-stat-lines")).toHaveTextContent("2");
    expect(screen.getByTestId("journey-stat-streak")).toHaveTextContent("1");
    // Darunter steht das Gesamtlevel (Summe aller Abzeichen-Stufen). Je nach
    // Wochentag bringt das Wochenende einen Punkt — Level 1 ist beides.
    expect(
      screen.getByText(/Gesamtlevel 1 · noch [34] bis Level 2/, { selector: "span" }),
    ).toBeInTheDocument();

    const badges = screen.getByRole("heading", { name: "Abzeichen" }).parentElement!;
    const trips = badges.querySelector<HTMLElement>('[data-badge="trips"]');
    const roundTrip = badges.querySelector<HTMLElement>('[data-badge="roundTrip"]');
    expect(trips).toHaveAttribute("data-earned", "true");
    expect(trips).toHaveTextContent("Level 1 · 3/5");
    expect(roundTrip).toHaveAttribute("data-earned", "false");
    // Auch Zaehler-Abzeichen nennen auf Stufe 0 das naechste Ziel.
    expect(roundTrip).toHaveTextContent("Nächstes Ziel: 1");
    expect(roundTrip!.querySelector("[data-level-bar]")).not.toBeNull();

    // Nach Thema gruppiert, jedes Abzeichen mit einer Zeile dazu, wie es geht.
    expect(screen.getByRole("heading", { name: "Stufen" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Fahrverhalten" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Verkehrsmittel" })).toBeInTheDocument();
    expect(screen.getByText("Jede Fahrt mit dem Begleiter zählt.")).toBeInTheDocument();
    expect(screen.getByText("Steige unterwegs auf eine andere Linie um.")).toBeInTheDocument();
    // Erreichte Stufe 0 nennt trotzdem das naechste Ziel statt nur „Noch offen".
    const streak = badges.querySelector<HTMLElement>('[data-badge="streak"]');
    expect(streak).toHaveTextContent("Nächstes Ziel: 3");

    expect(screen.getByText(/Bozen, Bahnhof/)).toBeInTheDocument();
    expect(screen.getByText(/Meran, Bahnhof/)).toBeInTheDocument();
    expect(screen.getByText(/201 · 202/)).toBeInTheDocument();
  });

  it("zeigt alle Fahrten als Chips wie in der Suchmaske", () => {
    const entries = Array.from({ length: 7 }, (_, index) => ({
      id: `plan-${index}`,
      completedAt: 1_700_000_000_000 - index,
      day: "2026-12-19",
      origin: `Start ${index}`,
      destination: `Ziel ${index}`,
      lines: [`10${index}`],
      kinds: ["bus" as const],
      rides: 1,
    }));
    writeJourneyLog({
      version: 2,
      totalTrips: entries.length,
      entries,
      days: ["2026-12-19"],
      lines: entries.flatMap((entry) => entry.lines),
      kinds: ["bus"],
      counts: { ...emptyCounts(), bus: entries.length },
      badges: ["trips", "bus"],
      lastUnlocked: null,
    });

    render(withI18n(<JourneyBookDialog onClose={() => {}} onPlan={() => {}} />));

    const liste = screen.getByRole("list", { name: "Alle Fahrten" });
    // Alle gespeicherten Fahrten, nicht nur die letzten fuenf.
    expect(
      within(liste).getAllByRole("button", { name: /Fahrt entfernen/ }),
    ).toHaveLength(entries.length);
    expect(within(liste).getByText("Start 6")).toBeInTheDocument();
    expect(within(liste).getByText("19.12.2026 · 106")).toBeInTheDocument();
    // Jeder Entfernen-Knopf nennt seine Fahrt — 30-mal „Fahrt entfernen" waere
    // fuer Screenreader nicht unterscheidbar.
    expect(
      within(liste).getByRole("button", {
        name: "Fahrt entfernen: Start 6 → Ziel 6",
      }),
    ).toBeInTheDocument();
    // Der innere Scroller ist per Tastatur erreichbar (axe).
    expect(liste).toHaveAttribute("tabindex", "0");
  });

  it("entfernt einen falsch eingetragenen Eintrag", async () => {
    writeJourneyLog({
      version: 2,
      totalTrips: 2,
      entries: [
        {
          id: "plan-falsch",
          completedAt: 1_700_000_000_000,
          day: "2026-12-19",
          origin: "Neumarkt, Fleimstalstraße",
          destination: "Kaltern, Maria-Theresien-Straße",
          lines: ["122", "130", "131"],
          kinds: ["bus"],
          rides: 3,
        },
        {
          id: "plan-echt",
          completedAt: 1_699_999_000_000,
          day: "2026-12-19",
          origin: "Neumarkt, Fleimstalstraße",
          destination: "Bozen, Rittner Seilbahn",
          lines: ["120"],
          kinds: ["bus"],
          rides: 1,
        },
      ],
      days: ["2026-12-19"],
      lines: ["120", "122", "130", "131"],
      kinds: ["bus"],
      counts: { ...emptyCounts(), transfer: 1, bus: 2 },
      badges: ["trips", "transfer", "bus"],
      lastUnlocked: null,
    });

    render(withI18n(<JourneyBookDialog onClose={() => {}} onPlan={() => {}} />));
    const buttons = screen.getAllByRole("button", { name: /Fahrt entfernen/ });
    expect(buttons).toHaveLength(2);
    await userEvent.click(buttons[0]);

    expect(screen.getByTestId("journey-stat-trips")).toHaveTextContent("1");
    expect(screen.getByText(/Bozen, Rittner Seilbahn/)).toBeInTheDocument();
    expect(screen.queryByText(/Kaltern, Maria-Theresien-Straße/)).toBeNull();
  });

  it("schliesst per Knopf und Escape", async () => {
    const onClose = vi.fn();
    render(withI18n(<JourneyBookDialog onClose={onClose} onPlan={() => {}} />));

    await userEvent.click(screen.getByRole("button", { name: "Fahrtenbuch schließen" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("spricht Englisch", () => {
    render(withI18n(<JourneyBookDialog onClose={() => {}} onPlan={() => {}} />, "en"));
    const dialog = screen.getByRole("dialog", { name: "Journey log" });
    expect(within(dialog).getByText("No journeys recorded yet")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Plan now" })).toBeInTheDocument();
  });
});
