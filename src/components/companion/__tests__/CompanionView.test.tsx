import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CompanionPlan, CompanionState } from "@/domain/companion";
import { initialCompanionState } from "@/domain/companion";
import { emptyCounts } from "@/domain/journeyLog";
import { withI18n } from "@/i18n/testing";
import type { CompanionController } from "@/hooks/useCompanion";
import { CompanionView } from "../CompanionView";
import { writeJourneyLog } from "@/lib/journeyStorage";

const NOW = 1_700_000_000_000;

const plan: CompanionPlan = {
  id: "plan-1",
  createdAt: NOW,
  origin: { id: "66000468", name: "Bozen, Bahnhof" },
  destination: { id: "66000468", name: "Bozen, Bahnhof" },
  legs: [
    {
      index: 0,
      line: "201",
      direction: "Meran",
      product: "Bus",
      mot: "5",
      from: {
        id: "66000468",
        name: "Bozen, Bahnhof",
        planned: "10:05",
        platform: "C",
        coords: "11.358386,46.496637",
      },
      to: { id: "66000210", name: "Meran, Bahnhof", planned: "10:40" },
      stops: [
        { id: "66000468", name: "Bozen, Bahnhof", planned: "10:05", platform: "C" },
        { id: "66002084", name: "Bozen, Waltherplatz", planned: "10:15" },
        { id: "66000200", name: "Terlan", planned: "10:25" },
        { id: "66000210", name: "Meran, Bahnhof", planned: "10:40" },
      ],
    },
    {
      index: 1,
      line: "202",
      direction: "Bozen",
      product: "Bus",
      mot: "5",
      from: { id: "66000210", name: "Meran, Bahnhof", planned: "10:45", platform: "1" },
      to: { id: "66000468", name: "Bozen, Bahnhof", planned: "11:20" },
      stops: [
        { id: "66000210", name: "Meran, Bahnhof", planned: "10:45", platform: "1" },
        { id: "66000468", name: "Bozen, Bahnhof", planned: "11:20" },
      ],
    },
  ],
  leadMinutes: 5,
  alightStopsBefore: 2,
  noticeKeys: [],
};

const run = {
  destination: "Meran",
  lineName: "201",
  path: null,
  stops: [
    {
      id: "66000468",
      name: "Bozen, Bahnhof",
      time: "10:05",
      delayMin: 2,
      platform: "C",
      coords: "11.358386,46.496637",
    },
    { id: "66002084", name: "Bozen, Waltherplatz", time: "10:15", delayMin: 2 },
    { id: "66000200", name: "Terlan", time: "10:25", delayMin: 2 },
    { id: "66000210", name: "Meran, Bahnhof", time: "10:40", delayMin: 2 },
  ],
};

function controller(overrides: Partial<CompanionController> = {}): CompanionController {
  const state: CompanionState = {
    ...initialCompanionState(plan, NOW),
    phase: "riding",
    progressIndex: 1,
  };
  return {
    plan,
    state,
    leg: plan.legs[0],
    lastEvent: null,
    firstNotification: null,
    live: { legIndex: 0, run, platform: "C", cancelled: false },
    position: null,
    error: false,
    updatedAt: null,
    isFetching: false,
    refresh: vi.fn(),
    start: vi.fn(),
    startFromDeparture: vi.fn(),
    stop: vi.fn(),
    correct: vi.fn(),
    ...overrides,
  };
}

describe("CompanionView", () => {
  it("zeigt den aktuellen Halt, den naechsten und das Abschnittsziel", () => {
    render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));

    expect(screen.getAllByText("Abschnitt 1 von 2").length).toBeGreaterThan(0);
    expect(screen.getByText(/Dauer: 35 min/)).toBeInTheDocument();
    // Reiseuebersicht: effektive Startzeit inkl. Verspaetung (10:05 + 2).
    expect(screen.getByText("10:07")).toBeInTheDocument();
    expect(screen.getByTestId("companion-stop-current")).toHaveTextContent("Bozen, Waltherplatz");
    // Perlenkette zeigt Planzeit + Verspaetung, nicht die hochgerechnete Zeit.
    expect(screen.getByTestId("companion-stop-current")).toHaveTextContent("10:15");
    expect(screen.getByTestId("companion-stop-current")).not.toHaveTextContent("10:17");
    expect(screen.getByTestId("companion-stop-next")).toHaveTextContent("Terlan");
    // Uhrzeit/Countdown und die Haltestellen-Zeile gehoeren zum Ausstieg am
    // Abschnittsende — nicht zum naechsten Zwischenhalt.
    const status = screen.getByTestId("companion-status");
    expect(status).toHaveTextContent("Ausstieg");
    expect(status).toHaveTextContent("Meran, Bahnhof");
    expect(status).toHaveTextContent("Noch 2 Haltestellen bis zum Umstieg");
    expect(status).toHaveTextContent("10:42");
    // Naechster Halt und Ausstieg stehen auf derselben Ebene: Icon, Label
    // oben, Haltestelle darunter. Der aktuelle Halt ist aus der Box raus.
    const naechster = screen.getByTestId("companion-next-stop");
    expect(naechster).toHaveTextContent("Nächster Halt");
    expect(naechster).toHaveTextContent("Terlan");
    const ausstieg = screen.getByTestId("companion-focus-stop");
    expect(ausstieg.className).toBe(naechster.className);
    expect(screen.queryByTestId("companion-current-stop")).toBeNull();
    // Reihenfolge in der Box: naechster Halt, Ausstieg.
    expect(naechster.compareDocumentPosition(ausstieg)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(status).toHaveTextContent("Ausstieg");
  });

  it("zeigt die Reiseuebersicht als Schiene mit Start, Ziel, Zeiten und Dauer", () => {
    render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));

    const overview = screen.getByTestId("companion-overview");
    // Ring oben, Punkt unten — die Richtung steckt in der Schiene.
    expect(within(overview).getByTestId("companion-overview-start")).toBeInTheDocument();
    expect(
      within(overview).getByTestId("companion-overview-destination"),
    ).toBeInTheDocument();
    // Volle Haltestellennamen, nicht die kurze Form der Etappenkoepfe.
    expect(overview).toHaveTextContent("Bozen, Bahnhof");
    // Start mit Echtzeit (10:05 + 2), Ziel die Planzeit; Dauer und Umstiege
    // stehen in der Mittelzeile.
    expect(overview).toHaveTextContent("10:07");
    expect(overview).toHaveTextContent("11:20");
    expect(overview).toHaveTextContent("1:13 h");
    expect(overview).toHaveTextContent("1× umsteigen");
    // Die Zeiten sind fuer Screenreader benannt.
    expect(within(overview).getByText("Abfahrt")).toBeInTheDocument();
    expect(within(overview).getByText("Ankunft")).toBeInTheDocument();
  });

  it("laesst nur den Fusswegtext umbrechen, nicht die Linienrichtung", () => {
    const longWalk: CompanionPlan = {
      ...plan,
      origin: { id: "a", name: "Bozen, Bahnhof" },
      destination: { id: "b", name: "Trudner Bach" },
      legs: [
        {
          ...plan.legs[0],
          walk: true,
          line: "",
          product: "Fußweg",
          modeType: "100",
          tripKey: undefined,
          lineStateless: undefined,
          from: { id: "a", name: "Bozen, Bahnhof", planned: "09:55", platform: null },
          to: { id: "b", name: "Trudner Bach", planned: "10:09" },
          stops: [
            { id: "a", name: "Bozen, Bahnhof", planned: "09:55" },
            { id: "b", name: "Trudner Bach", planned: "10:09" },
          ],
        },
      ],
    };
    const walkState = initialCompanionState(longWalk, NOW);
    render(
      withI18n(
        <CompanionView
          controller={controller({
            plan: longWalk,
            state: walkState,
            leg: longWalk.legs[0],
            live: null,
          })}
          onClose={() => {}}
        />,
      ),
    );

    const status = screen.getByTestId("companion-status");
    const walkText = within(status).getByText("Fußweg nach Trudner Bach");
    expect(walkText).toHaveClass("break-words");
    expect(walkText).not.toHaveClass("truncate");
  });

  it("schneidet die Linienrichtung weiter ab statt umzubrechen", () => {
    render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));

    const direction = within(screen.getByTestId("companion-status")).getByText("Meran", {
      exact: true,
    });
    expect(direction).toHaveClass("truncate");
    expect(direction).not.toHaveClass("break-words");
  });

  it("benennt vor dem Einstieg den Einstiegshalt und die Halte bis zum Umstieg", () => {
    const state = initialCompanionState(plan, NOW);
    render(withI18n(<CompanionView controller={controller({ state })} onClose={() => {}} />));

    const status = screen.getByTestId("companion-status");
    expect(status).toHaveTextContent("Einstieg");
    expect(status).toHaveTextContent("Bozen, Bahnhof");
    expect(status).toHaveTextContent("Noch 3 Haltestellen bis zum Umstieg");
  });

  it("zeigt auf der letzten Etappe den Ausstieg und die Halte bis zum Ziel", () => {
    const lastLeg = plan.legs[1];
    const state = {
      ...initialCompanionState(plan, NOW),
      phase: "riding" as const,
      legIndex: 1,
      progressIndex: 0,
    };
    const lastRun = {
      ...run,
      destination: "Bozen",
      lineName: "202",
      stops: [
        { id: "66000210", name: "Meran, Bahnhof", time: "10:45", delayMin: 0, platform: "1" },
        { id: "66000468", name: "Bozen, Bahnhof", time: "11:20", delayMin: 0 },
      ],
    };
    render(
      withI18n(
        <CompanionView
          controller={controller({
            leg: lastLeg,
            state,
            live: { legIndex: 1, run: lastRun, platform: "1", cancelled: false },
          })}
          onClose={() => {}}
        />,
      ),
    );

    const status = screen.getByTestId("companion-status");
    expect(status).toHaveTextContent("Ausstieg");
    expect(status).toHaveTextContent("Bozen, Bahnhof");
    expect(status).toHaveTextContent("Noch 1 Haltestelle bis zum Ziel");
  });

  it("blaettert durch die Etappen und zeigt nur die gewaehlte", async () => {
    render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));

    const verlauf = screen.getByTestId("companion-timeline");
    expect(within(verlauf).getByText("Bozen, Waltherplatz")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Abschnitt 2 von 2/ }));
    expect(within(verlauf).getByText("Bozen", { exact: true })).toBeInTheDocument();
    expect(within(verlauf).queryByText("Bozen, Waltherplatz")).toBeNull();
    expect(screen.getAllByText("Abschnitt 2 von 2").length).toBeGreaterThan(0);
  });

  it("meldet Korrektur und Beenden", async () => {
    const correct = vi.fn();
    const stop = vi.fn();
    const onClose = vi.fn();
    render(
      withI18n(
        <CompanionView controller={controller({ correct, stop })} onClose={onClose} />,
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Bin ausgestiegen" }));
    expect(correct).toHaveBeenCalledWith("alighted");

    await userEvent.click(screen.getByRole("button", { name: "Begleiter beenden" }));
    expect(stop).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("zeigt ohne Fahrt denselben leeren Zustand wie das Fahrtenbuch", () => {
    render(
      withI18n(
        <CompanionView
          controller={controller({ plan: null, state: null, leg: null, live: null })}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByText("Noch keine Fahrt eingetragen")).toBeInTheDocument();
    expect(screen.getByText(/Plane eine Verbindung und öffne sie/)).toBeInTheDocument();
    expect(screen.getByText(/Mit Standort erkennt der Begleiter/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jetzt planen" })).toBeInTheDocument();
  });

  it("schickt die Karte auf den aktuellen Halt", async () => {
    const onShowMap = vi.fn();
    render(
      withI18n(
        <CompanionView controller={controller()} onClose={() => {}} onShowMap={onShowMap} />,
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Auf der Karte zeigen" }));
    expect(onShowMap).toHaveBeenCalledWith("11.358386,46.496637");
  });

  it("oeffnet den Kompass neben dem Karten-Knopf", async () => {
    const onShowCompass = vi.fn();
    render(
      withI18n(
        <CompanionView
          controller={controller()}
          onClose={() => {}}
          onShowCompass={onShowCompass}
        />,
      ),
    );
    const knopf = screen.getByTestId("companion-compass-button");
    expect(knopf).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(knopf);
    expect(onShowCompass).toHaveBeenCalledOnce();
  });

  it("zeigt den geoeffneten Kompass als gedrueckt", () => {
    render(
      withI18n(
        <CompanionView
          controller={controller()}
          onClose={() => {}}
          onShowCompass={() => {}}
          compassOpen
        />,
      ),
    );
    expect(screen.getByTestId("companion-compass-button")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("zeigt lange Countdowns in Stunden wie bei Verbindungen", () => {
    /* Zeitzone explizit (Europe/Rome, wie `lib/zone.ts`) — Ortszeit des
       Rechners wäre in CI (UTC) eine Stunde früher. */
    vi.useFakeTimers({ now: new Date("2026-01-15T03:06:00+01:00") });
    try {
      render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));
      /* 03:06 bis Ausstieg 10:42 (10:40 + 2) = 456 min -> "7:36 h". */
      expect(screen.getByText("in 7:36 h")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("zeigt im Kopf den Aktualisieren-Knopf mit Zaehler und laedt sofort", async () => {
    const refresh = vi.fn();
    render(
      withI18n(
        <CompanionView
          controller={controller({ refresh, updatedAt: Date.now() - 12_000 })}
          onClose={() => {}}
        />,
      ),
    );
    const knopf = screen.getByRole("button", { name: "Fahrtbegleiter aktualisieren" });
    expect(screen.getByText("vor 12 s aktualisiert")).toBeInTheDocument();
    await userEvent.click(knopf);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("zeigt den Standort-Knopf und schaltet die Ortung per Tipp", async () => {
    const onLocationToggle = vi.fn();
    const onGeofenceToggle = vi.fn();
    const { rerender } = render(
      withI18n(
        <CompanionView
          controller={controller()}
          onClose={() => {}}
          locationOn
          onLocationToggle={onLocationToggle}
          onGeofenceToggle={onGeofenceToggle}
        />,
      ),
    );
    const knopf = screen.getByRole("button", { name: "Ortung deaktivieren" });
    expect(knopf).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(knopf);
    expect(onLocationToggle).toHaveBeenCalledOnce();
    // Ein normaler Tipp fasst die Fangradien nicht an.
    expect(onGeofenceToggle).not.toHaveBeenCalled();

    rerender(
      withI18n(
        <CompanionView
          controller={controller()}
          onClose={() => {}}
          locationOn={false}
          onLocationToggle={onLocationToggle}
          onGeofenceToggle={onGeofenceToggle}
        />,
      ),
    );
    expect(
      screen.getByRole("button", { name: "Ortung aktivieren" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("schaltet die Fangradien per langem Halten — nicht per Tipp", async () => {
    vi.useFakeTimers();
    try {
      const onLocationToggle = vi.fn();
      const onGeofenceToggle = vi.fn();
      render(
        withI18n(
          <CompanionView
            controller={controller()}
            onClose={() => {}}
            locationOn
            onLocationToggle={onLocationToggle}
            onGeofenceToggle={onGeofenceToggle}
          />,
        ),
      );
      const knopf = screen.getByTestId("companion-location-toggle");

      fireEvent.pointerDown(knopf, { button: 0 });
      await act(async () => {
        vi.advanceTimersByTime(600);
      });
      expect(onGeofenceToggle).toHaveBeenCalledTimes(1);
      expect(onLocationToggle).not.toHaveBeenCalled();

      // Loslassen: der nachlaufende Klick gehoert dem Longpress.
      fireEvent.pointerUp(knopf);
      fireEvent.click(knopf);
      expect(onLocationToggle).not.toHaveBeenCalled();
      expect(onGeofenceToggle).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("schaltet die Fangradien auch per Doppeltipp", async () => {
    const onLocationToggle = vi.fn();
    const onGeofenceToggle = vi.fn();
    render(
      withI18n(
        <CompanionView
          controller={controller()}
          onClose={() => {}}
          locationOn
          onLocationToggle={onLocationToggle}
          onGeofenceToggle={onGeofenceToggle}
        />,
      ),
    );
    const knopf = screen.getByTestId("companion-location-toggle");
    await userEvent.click(knopf);
    await userEvent.click(knopf);

    expect(onGeofenceToggle).toHaveBeenCalledTimes(1);
    /*
      Der erste Tipp wird zurueckgenommen: die Ortung steht danach wie vorher
      (zwei Umschaltungen), damit sich die Fangradien unabhaengig davon
      ein-/ausblenden lassen.
    */
    expect(onLocationToggle).toHaveBeenCalledTimes(2);
  });

  it("laesst den Standort-Knopf schon vor dem Fahrtbeginn umschalten", async () => {
    /*
      Vorher war der Knopf bis zum Einstieg deaktiviert („Ortung startet,
      sobald die Fahrt beginnt"). Wer schon auf dem Weg zum Einstieg zentrieren
      wollte, konnte das nicht (Wunsch 21.12.).
    */
    const onLocationToggle = vi.fn();
    const before = controller({
      state: {
        ...initialCompanionState(plan, NOW),
        phase: "before-boarding",
      },
    });
    render(
      withI18n(
        <CompanionView
          controller={before}
          onClose={() => {}}
          locationOn
          onLocationToggle={onLocationToggle}
        />,
      ),
    );
    const knopf = screen.getByRole("button", { name: "Ortung deaktivieren" });
    expect(knopf).toBeEnabled();
    expect(knopf).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(knopf);
    expect(onLocationToggle).toHaveBeenCalledTimes(1);
  });

  it("zeigt den Standort-Knopf vor dem Start auch ausgeschaltet", () => {
    const before = controller({
      state: {
        ...initialCompanionState(plan, NOW),
        phase: "before-boarding",
      },
    });
    render(
      withI18n(
        <CompanionView
          controller={before}
          onClose={() => {}}
          locationOn={false}
          onLocationToggle={() => {}}
        />,
      ),
    );
    const knopf = screen.getByRole("button", { name: "Ortung aktivieren" });
    expect(knopf).toBeEnabled();
    expect(knopf).toHaveAttribute("aria-pressed", "false");
  });

  it("schliesst ueber das X", async () => {
    const onClose = vi.fn();
    render(withI18n(<CompanionView controller={controller()} onClose={onClose} />));
    await userEvent.click(
      screen.getByRole("button", { name: "Fahrtbegleiter schließen" }),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("zeigt Zielhaltestelle und Umstiegszeit der Etappe", () => {
    render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));
    expect(screen.getByTestId("companion-stop-destination")).toHaveTextContent("Meran, Bahnhof");
    expect(screen.getByText("Umstieg · 5 min Zeit")).toBeInTheDocument();
  });

  it("blaettert mit den Pfeilen durch die Etappen", async () => {
    render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));
    await userEvent.click(screen.getByRole("button", { name: "Nächster Abschnitt" }));
    expect(screen.getByText("Bozen", { exact: true })).toBeInTheDocument();
  });

  it("meldet Neu planen", async () => {
    const onReplan = vi.fn();
    /*
      Der Knopf steht nur noch am Ziel in der Abschlusskarte (Wunsch 20.12.):
      unten in der Fusszeile war er zu leicht versehentlich zu treffen.
      Eigene Fahrt-Kennung, damit das Konfetti (je Fahrt einmal) hier nicht
      verbraucht wird.
    */
    const donePlan = { ...plan, id: "plan-neu-planen" };
    render(
      withI18n(
        <CompanionView
          controller={controller({
            plan: donePlan,
            state: { ...initialCompanionState(donePlan, NOW), phase: "done" },
          })}
          onClose={() => {}}
          onReplan={onReplan}
        />,
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Neu planen" }));
    expect(onReplan).toHaveBeenCalledOnce();
  });

  it("zeigt unten einen Wisch-Indikator mit einem Punkt je Abschnitt", async () => {
    render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));

    const indikator = screen.getByTestId("companion-leg-indicator");
    const punkte = within(indikator).getAllByRole("button");
    expect(punkte).toHaveLength(plan.legs.length);
    expect(punkte[0]).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(
      within(indikator).getByRole("button", { name: "Abschnitt 2 wählen" }),
    );
    expect(
      within(indikator).getByRole("button", { name: "Abschnitt 2 wählen" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByText("Abschnitt 2 von 2").length).toBeGreaterThan(0);
  });

  it("laesst den Indikator bei einer einzigen Etappe weg", () => {
    const einLeg = {
      ...plan,
      legs: [plan.legs[0]],
    };
    render(
      withI18n(
        <CompanionView
          controller={controller({
            plan: einLeg,
            state: { ...initialCompanionState(einLeg, NOW), phase: "riding" },
          })}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.queryByTestId("companion-leg-indicator")).toBeNull();
  });

  it("zeigt unten keinen Neu-planen-Knopf mehr", () => {
    // Wunsch 20.12.: nur noch „Begleiter beenden" in der Fusszeile.
    render(
      withI18n(
        <CompanionView controller={controller()} onClose={() => {}} onReplan={() => {}} />,
      ),
    );
    expect(screen.queryByRole("button", { name: "Neu planen" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Begleiter beenden" })).toBeInTheDocument();
  });

  it("schliesst den leeren Zustand ueber Jetzt planen", async () => {
    const onClose = vi.fn();
    render(
      withI18n(
        <CompanionView
          controller={controller({ plan: null, state: null, leg: null, live: null })}
          onClose={onClose}
        />,
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Jetzt planen" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("korrigiert den Einstieg erst waehrend der Fahrt", async () => {
    const correct = vi.fn();
    const before = {
      ...initialCompanionState(plan, NOW),
      phase: "before-boarding" as const,
    };
    const { unmount } = render(
      withI18n(
        <CompanionView
          controller={controller({ state: before, correct })}
          onClose={() => {}}
        />,
      ),
    );
    // Vor dem Einstieg gibt es den Gegenknopf nicht — dort waere er wirkungslos.
    expect(screen.queryByRole("button", { name: "Noch nicht eingestiegen" })).toBeNull();
    unmount();

    render(
      withI18n(<CompanionView controller={controller({ correct })} onClose={() => {}} />),
    );
    await userEvent.click(screen.getByRole("button", { name: "Noch nicht eingestiegen" }));
    expect(correct).toHaveBeenCalledWith("not-boarded");
  });

  it("blaettert per Wischgeste ueber den Reiseverlauf", () => {
    const onSelectLeg = vi.fn();
    render(
      withI18n(
        <CompanionView controller={controller()} onClose={() => {}} onSelectLeg={onSelectLeg} />,
      ),
    );
    const timeline = screen.getByTestId("companion-timeline");
    fireEvent.pointerDown(timeline, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 300,
      clientY: 400,
    });
    fireEvent.pointerUp(timeline, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 200,
      clientY: 400,
    });
    expect(onSelectLeg).toHaveBeenCalledWith(1);
  });

  it("meldet die gewaehlte Etappe fuer die Karte", async () => {
    const onSelectLeg = vi.fn();
    render(
      withI18n(
        <CompanionView controller={controller()} onClose={() => {}} onSelectLeg={onSelectLeg} />,
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Nächster Abschnitt" }));
    expect(onSelectLeg).toHaveBeenCalledWith(1);
  });

  it("faerbt Zuege wie im Rest der App", () => {
    const trainPlan: CompanionPlan = {
      ...plan,
      legs: [
        {
          ...plan.legs[0],
          line: "16672",
          direction: "Brennero",
          product: "Regionalzug",
          modeType: "6",
          code: "0",
          symbol: "REG",
          mot: undefined,
        },
      ],
    };
    const trainState = initialCompanionState(trainPlan, NOW);
    render(
      withI18n(
        <CompanionView
          controller={controller({
            plan: trainPlan,
            state: trainState,
            leg: trainPlan.legs[0],
            live: null,
          })}
          onClose={() => {}}
        />,
      ),
    );
    const badges = screen.getAllByText("16672");
    expect(badges.length).toBeGreaterThan(0);
    for (const badge of badges) {
      expect(badge.getAttribute("style") ?? "").toContain("--line-train");
    }
  });

  it("zeigt einen Fussweg als Etappe", () => {
    const walkPlan: CompanionPlan = {
      ...plan,
      origin: { id: "a", name: "Bozen, Bahnhof" },
      destination: { id: "b", name: "Meran, Bahnhof" },
      legs: [
        {
          ...plan.legs[0],
          walk: true,
          line: "",
          product: "Fußweg",
          modeType: "100",
          tripKey: undefined,
          lineStateless: undefined,
          from: {
            id: "a",
            name: "Bozen, Bahnhof",
            planned: "09:55",
            platform: null,
          },
          to: { id: "b", name: "Meran, Bahnhof", planned: "10:05" },
        },
      ],
    };
    const walkState = initialCompanionState(walkPlan, NOW);
    render(
      withI18n(
        <CompanionView
          controller={controller({
            plan: walkPlan,
            state: walkState,
            leg: walkPlan.legs[0],
            live: null,
          })}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByText("Vor dem Losgehen")).toBeInTheDocument();
    expect(screen.getAllByText("Fußweg nach Bahnhof").length).toBeGreaterThan(0);
    expect(screen.getByText("Nächster Schritt")).toBeInTheDocument();
    expect(screen.getByText("Losgehen")).toBeInTheDocument();
    // Fussweg: eigener Wortlaut statt "eingestiegen"; der Gegenknopf
    // erscheint erst, wenn der Fussweg laeuft.
    expect(screen.getByRole("button", { name: "Bin losgegangen" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Noch nicht losgegangen" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Bin eingestiegen" })).toBeNull();
    // Der Fussweg-Badge zeigt die Dauer, sonst bleibt die Kapsel leer.
    expect(screen.getAllByText("10′").length).toBeGreaterThan(0);
    /*
      Screenreader hoeren den Fussweg EINMAL mit Dauer und Ziel — nicht
      zusaetzlich das Badge („Fussweg 10 Minuten") neben „Fussweg nach …".
    */
    expect(
      within(screen.getByTestId("companion-status")).getByText(
        "Fußweg 10 Minuten nach Bahnhof",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Fußweg 10 Minuten/ })).toBeNull();
  });

  it("nennt den Knopf beim Fussweg Bin angekommen", () => {
    const walkPlan: CompanionPlan = {
      ...plan,
      legs: [
        {
          ...plan.legs[0],
          walk: true,
          line: "",
          product: "Fußweg",
          modeType: "100",
          stops: [
            { id: "a", name: "Neumarkt, Vill", planned: "12:26" },
            { id: "b", name: "Neumarkt, Fleimstalerstraße", planned: "12:39" },
          ],
        },
      ],
    };
    const walkState: CompanionState = {
      ...initialCompanionState(walkPlan, NOW),
      phase: "riding",
      progressIndex: 1,
    };
    render(
      withI18n(
        <CompanionView
          controller={controller({
            plan: walkPlan,
            state: walkState,
            leg: walkPlan.legs[0],
            live: null,
          })}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByRole("button", { name: "Bin angekommen" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Noch nicht losgegangen" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bin ausgestiegen" })).toBeNull();
  });

  it("markiert einen uebersprungenen Halt in der Perlenkette", () => {
    const skippedRun = {
      ...run,
      stops: run.stops.map((stop) =>
        stop.id === "66002084" ? { ...stop, skipped: true } : stop,
      ),
    };
    render(
      withI18n(
        <CompanionView
          controller={controller({
            live: { legIndex: 0, run: skippedRun, platform: "C", cancelled: false },
          })}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByTestId("companion-stop-current")).toHaveTextContent("fällt aus");
    expect(screen.getByTestId("companion-stop-current")).toHaveTextContent("Waltherplatz");
  });

  it("gibt jeder Etappe einen klaren Start- und Endknoten", async () => {
    const before = initialCompanionState(plan, NOW);
    render(
      withI18n(
        <CompanionView
          controller={controller({ state: before })}
          onClose={() => {}}
        />,
      ),
    );
    // Vor dem Start ist der erste Halt ein offener Start-Ring; das Etappenende
    // bleibt der Umstiegsknoten.
    expect(screen.getAllByTestId("companion-node-start").length).toBeGreaterThan(0);
    expect(screen.getByTestId("companion-node-interchange")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Abschnitt 2 von 2/ }));
    expect(screen.getByTestId("companion-node-destination")).toBeInTheDocument();
  });

  it("zeigt die Meldungen der Fahrt als eigene Sektion", async () => {
    /*
      EFA-Meldungen zur Verbindung standen bisher nur in den
      Verbindungsdetails; im Begleiter fehlten sie (gemeldet 18.12.).
    */
    const { unmount } = render(
      withI18n(<CompanionView controller={controller()} onClose={() => {}} />),
    );
    expect(screen.queryByTestId("companion-notices")).toBeNull();
    unmount();

    const langerText =
      "<p>Die Linie 120 faehrt zwischen 20:00 und 23:00 ueber die Museumstrasse. " +
      "Die Halte Waltherplatz und Loris-Mussy-Strasse werden in dieser Zeit nicht bedient. " +
      "Ersatzhalt ist der Bahnhofplatz.</p>";
    const mitMeldung = {
      ...plan,
      legs: plan.legs.map((leg, index) =>
        index === 0
          ? {
              ...leg,
              notices: [
                { title: "Baustelle", subtitle: "Linie 120", html: langerText },
                { title: "Kurz", html: "<p>Kurzer Hinweis</p>" },
              ],
            }
          : leg,
      ),
    };
    const view = render(
      withI18n(<CompanionView controller={controller({ plan: mitMeldung })} onClose={() => {}} />),
    );
    const sektion = screen.getByTestId("companion-notices");
    expect(sektion).toHaveTextContent("Meldungen zu dieser Fahrt");
    expect(sektion).toHaveTextContent("Baustelle");
    expect(sektion).toHaveTextContent("Museumstrasse");

    // Langer Text ist gekuerzt und laesst sich aufklappen (gemeldet 18.12.).
    const mehr = screen.getByRole("button", { name: "Mehr anzeigen" });
    expect(mehr).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(mehr);
    const weniger = screen.getByRole("button", { name: "Weniger anzeigen" });
    expect(weniger).toHaveAttribute("aria-expanded", "true");
    // Bei „Weniger anzeigen" zeigt der Pfeil nach oben.
    expect(weniger.querySelector('path[d^="m18 15"]')).not.toBeNull();
    // Der kurze Hinweis bekommt keinen Knopf: nur EIN „Mehr anzeigen".
    expect(screen.getAllByRole("button", { name: /anzeigen/ })).toHaveLength(1);

    // Meldungsblock mit X ausblenden — beim naechsten Oeffnen ist er wieder da.
    await userEvent.click(screen.getByRole("button", { name: "Meldungen ausblenden" }));
    expect(screen.queryByTestId("companion-notices")).toBeNull();
    view.unmount();
    render(
      withI18n(<CompanionView controller={controller({ plan: mitMeldung })} onClose={() => {}} />),
    );
    expect(screen.getByTestId("companion-notices")).toBeInTheDocument();
  });

  it("zeigt am Ziel den Ankunftstext und beide Wege in der Karte", () => {
    /*
      Gemeldet 18.12.: Am Ziel stand in der Karte „Noch 8 Haltestellen", und
      die beiden Knoepfe lagen weit unten in der Fusszeile.
    */
    // Eigene Fahrt-Kennung: das Konfetti je Fahrt darf hier nicht verbraucht
    // werden (eigener Test weiter unten).
    const donePlan = { ...plan, id: "plan-ankunft" };
    const done = {
      ...initialCompanionState(donePlan, NOW),
      phase: "done" as const,
      legIndex: donePlan.legs.length - 1,
    };
    render(
      withI18n(
        <CompanionView
          controller={controller({ plan: donePlan, state: done })}
          onClose={() => {}}
          onReplan={() => {}}
        />,
      ),
    );

    const karte = screen.getByTestId("companion-status");
    expect(karte).toHaveTextContent("Du bist angekommen.");
    // Keine Abschlussfloskel und keine Haltezahl mehr in der Karte
    // (gemeldet 18.12.).
    expect(karte).not.toHaveTextContent("Hoffentlich");
    expect(karte).not.toHaveTextContent("Noch");
    expect(within(karte).getByRole("button", { name: "Neu planen" })).toBeInTheDocument();
    // Nur einmal: die Fusszeile ist am Ziel aus.
    expect(screen.getAllByRole("button", { name: "Begleiter beenden" })).toHaveLength(1);
    expect(within(karte).getByRole("button", { name: "Begleiter beenden" })).toBeInTheDocument();
  });

  it("zeigt am Ziel ein kleines Konfetti", () => {
    /*
      Wunsch 18.12.: Wer auf der letzten Etappe ankommt, sieht kurz Konfetti.
      Nur dann — waehrend der Fahrt bleibt der Kopf ruhig.
    */
    const { unmount } = render(
      withI18n(<CompanionView controller={controller()} onClose={() => {}} />),
    );
    expect(screen.queryByTestId("companion-confetti")).toBeNull();
    unmount();

    const done = {
      ...initialCompanionState(plan, NOW),
      phase: "done" as const,
      legIndex: plan.legs.length - 1,
    };
    const zweite = render(
      withI18n(<CompanionView controller={controller({ state: done })} onClose={() => {}} />),
    );
    const ebene = screen.getByTestId("companion-confetti");
    expect(ebene).toBeInTheDocument();
    // Viele Stuecke ueber den ganzen Bildschirm, nicht nur im Kopf.
    expect(zweite.container.querySelectorAll(".fp-confetti-piece").length).toBeGreaterThan(50);
    expect(ebene).toHaveClass("fixed");
    expect(ebene).toHaveClass("inset-0");
    // Dekoration: fuer Screenreader unsichtbar und ohne Klicks.
    expect(ebene).toHaveAttribute("aria-hidden", "true");
    expect(ebene).toHaveClass("pointer-events-none");
  });

  it("Knoten: Erreichtes gefuellt, der naechste Halt offen", () => {
    /*
      Vorher war es umgekehrt — der erreichte Halt ein offener Ring (sah wie
      der Start aus), der naechste ein gefuellter Punkt (sah wie das Ziel
      aus). Vor und nach der aktuellen Position las sich die Kette damit
      verkehrt (gemeldet 18.12.). Auch der erste Halt ist, sobald er gefahren
      ist, eine volle graue Kugel — nicht mehr der offene Start-Ring
      (gemeldet 20.12.).
    */
    render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));

    const next = screen.getByTestId("companion-node-next").className;
    expect(next).toContain("border-2");
    expect(next).toContain("border-[var(--ink-muted)]");

    // Gefahrene Halte (auch der erste und der „current"-Halt vor dem Marker)
    // sind volle dunkle Kugeln, keine offenen Ringe.
    const passed = screen.getAllByTestId("companion-node-passed");
    expect(passed).toHaveLength(2);
    for (const node of passed) {
      expect(node.className).toContain("size-3");
      expect(node.className).toContain("bg-[var(--ink-muted)]");
    }
    expect(screen.queryByTestId("companion-node-start")).toBeNull();
    expect(screen.queryByTestId("companion-node-current")).toBeNull();

    // Und in der Richtungszeile steht kein „Jetzt" mehr (gemeldet 18.12.).
    expect(screen.queryByText(/·\s*Jetzt/)).toBeNull();
  });

  it("alle Halte hinter der Position sind grau, auch der erste", () => {
    const state = {
      ...controller().state!,
      phase: "riding" as const,
      progressIndex: 2,
    };
    render(
      withI18n(
        <CompanionView
          controller={controller({ state })}
          onClose={() => {}}
        />,
      ),
    );
    const passedRows = [
      ...screen.getAllByTestId("companion-stop-passed"),
      screen.getByTestId("companion-stop-current"),
    ];
    expect(passedRows).toHaveLength(3);
    for (const row of passedRows) {
      expect(within(row).getByTestId("companion-node-passed").className).toContain(
        "bg-[var(--ink-muted)]",
      );
    }
    expect(screen.queryByTestId("companion-node-start")).toBeNull();
    expect(screen.queryByTestId("companion-node-current")).toBeNull();
  });

  it("zeigt Steig/Gleis nur am Anfang und Ende, nicht an Zwischenhalten", () => {
    const liveRun = {
      ...run,
      stops: run.stops.map((stop, index) => ({ ...stop, platform: `P${index + 1}` })),
    };
    render(
      withI18n(
        <CompanionView
          controller={controller({
            live: { legIndex: 0, run: liveRun, platform: "C", cancelled: false },
          })}
          onClose={() => {}}
        />,
      ),
    );
    // Erster Halt (Start) und Etappenende zeigen den Steig.
    expect(screen.getByText("Steig P1")).toBeInTheDocument();
    expect(screen.getByText("Steig P4")).toBeInTheDocument();
    // Zwischenhalte nicht — dort ist der Steig nutzlos (gemeldet 20.12.).
    expect(screen.queryByText("Steig P2")).toBeNull();
    expect(screen.queryByText("Steig P3")).toBeNull();
  });

  it("zentriert die Perle auf die erste Textzeile", () => {
    render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));

    const knotenVersatz = (testId: string, index = 0) =>
      screen.getAllByTestId(testId)[index].parentElement?.style.marginTop;
    // Gefahrener erster Halt: grosser Text (24 px), kleine Kugel (12 px).
    expect(knotenVersatz("companion-node-passed", 0)).toBe("0.375rem");
    // Der „current"-Halt vor dem Marker: kleiner Text, kleine Kugel.
    expect(knotenVersatz("companion-node-passed", 1)).toBe("0.5rem");
    // Kleiner Zwischenhalt: Text mit py-1 (20 px + 4 px), kleine Kugel.
    expect(knotenVersatz("companion-node-next")).toBe("0.5rem");
    // Etappenende (Umstieg): grosser Text, grosse Kugel (16 px).
    expect(knotenVersatz("companion-node-interchange")).toBe("0.25rem");
  });

  it("hebt in der Perlenkette nur den ersten und den letzten Halt hervor", () => {
    /*
      Fett und gross sind der erste Halt oben und das Etappenziel ganz unten,
      nicht der Halt hinter der aktuellen Position (gemeldet 19.12.).
    */
    render(withI18n(<CompanionView controller={controller()} onClose={() => {}} />));

    const first = within(screen.getByTestId("companion-stop-passed"));
    expect(first.getByText("Bozen, Bahnhof").closest("p")).toHaveClass(
      "text-base",
      "font-semibold",
    );
    const current = within(screen.getByTestId("companion-stop-current"));
    expect(current.getByText("Bozen, Waltherplatz").closest("p")).not.toHaveClass(
      "text-base",
      "font-semibold",
    );
    const last = within(screen.getByTestId("companion-stop-destination"));
    expect(last.getByText("Meran, Bahnhof").closest("p")).toHaveClass(
      "text-base",
      "font-semibold",
    );
  });

  it("richtet den hervorgehobenen Halt an der Ortung aus", () => {
    const { unmount } = render(
      withI18n(
        <CompanionView
          controller={controller({
            position: { lat: 46.496637, lon: 11.358386, accuracy: 10 },
          })}
          onClose={() => {}}
        />,
      ),
    );
    // Ortung am Bahnhof: der Bahnhof ist der aktuelle Halt, nicht der
    // Fahrplan-Stand (Waltherplatz).
    expect(screen.getByTestId("companion-stop-current")).toHaveTextContent("Bozen, Bahnhof");
    unmount();

    // Weit abseits der Strecke: keine Ortungs-Uebersteuerung.
    render(
      withI18n(
        <CompanionView
          controller={controller({
            position: { lat: 46.8, lon: 11.8, accuracy: 10 },
          })}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByTestId("companion-stop-current")).toHaveTextContent("Bozen, Waltherplatz");
  });

  it("rückt erst nach dem Verlassen des Fangbereichs auf den naechsten Halt vor", () => {
    const runWithCoords = {
      ...run,
      stops: [
        { ...run.stops[0], coords: "11.358386,46.496637" },
        { ...run.stops[1], coords: "11.35,46.50" },
        { ...run.stops[2], coords: "11.25,46.60" },
        { ...run.stops[3], coords: "11.16,46.67" },
      ],
    };
    const view = (lat: number, lon: number, progressIndex = 1) =>
      render(
        withI18n(
          <CompanionView
            controller={controller({
              state: {
                ...controller().state!,
                phase: "riding",
                progressIndex,
              },
              live: { legIndex: 0, run: runWithCoords, platform: "C", cancelled: false },
              position: { lat, lon, accuracy: 10 },
            })}
            onClose={() => {}}
          />,
        ),
      );

    // 300 m vor Terlan: ausserhalb des Fangbereichs, die Kette bleibt beim
    // Fahrplanstand (Waltherplatz).
    const far = view(46.6027, 11.25);
    expect(screen.getByTestId("companion-stop-current")).toHaveTextContent("Bozen, Waltherplatz");
    far.unmount();

    // 55 m vor Terlan: im Fangbereich (60 m) — Terlan bleibt noch der naechste
    // Halt, auch wenn die Zeitrechnung schon bei Terlan steht.
    const inside = view(46.6005, 11.25, 2);
    expect(screen.getByTestId("companion-stop-current")).toHaveTextContent("Bozen, Waltherplatz");
    expect(screen.getByTestId("companion-stop-next")).toHaveTextContent("Terlan");
    inside.unmount();

    // 150 m hinter Terlan: Radius verlassen — jetzt rueckt die Kette vor.
    view(46.6014, 11.25, 2);
    expect(screen.getByTestId("companion-stop-current")).toHaveTextContent("Terlan");
  });

  it("zeigt die aktuelle Position auf der Perlenkette", () => {
    const { container } = render(
      withI18n(<CompanionView controller={controller()} onClose={() => {}} />),
    );
    const marker = screen.getByText(/Aktuelle Position/);
    // Nur der Status, kein Haltename daneben.
    expect(marker).not.toHaveTextContent("Terlan");
    // Der Punkt ist derselbe pulsierende Standortpunkt wie auf der Karte.
    expect(container.querySelector(".user-dot .user-dot__core")).not.toBeNull();
    // Der fruehere „JETZT"-Chip am aktuellen Halt ist weg (redundant).
    expect(screen.getByTestId("companion-stop-current")).not.toHaveTextContent("Jetzt");
  });

  it("zeigt am Ziel den Fahrtenbuch-Eintrag und neue Abzeichen", () => {
    window.localStorage.clear();
    const donePlan = { ...plan, id: "plan-fahrtenbuch" };
    const done = {
      ...initialCompanionState(donePlan, NOW),
      phase: "done" as const,
      legIndex: donePlan.legs.length - 1,
    };
    writeJourneyLog({
      version: 2,
      totalTrips: 2,
      entries: [
        {
          id: donePlan.id,
          completedAt: NOW,
          day: "2026-12-19",
          origin: "Bozen, Bahnhof",
          destination: "Bozen, Bahnhof",
          lines: ["201", "202"],
          kinds: ["bus"],
          rides: 2,
        },
      ],
      days: ["2026-12-19"],
      lines: ["201", "202"],
      kinds: ["bus"],
      counts: { ...emptyCounts(), transfer: 1, bus: 1 },
      badges: ["trips", "transfer", "bus"],
      lastUnlocked: { planId: donePlan.id, badges: ["transfer"] },
    });
    try {
      render(
        withI18n(
          <CompanionView controller={controller({ plan: donePlan, state: done })} onClose={() => {}} />,
        ),
      );
      const karte = screen.getByTestId("companion-journey");
      expect(karte).toHaveTextContent("Im Fahrtenbuch gespeichert");
      expect(karte).toHaveTextContent("2 Fahrten");
      expect(karte).toHaveTextContent("Neues Abzeichen");
      expect(karte).toHaveTextContent("Umgestiegen");
    } finally {
      window.localStorage.clear();
    }
  });

  it("zeigt ohne Fahrtenbuch-Eintrag keine Fahrtenbuch-Karte am Ziel", () => {
    window.localStorage.clear();
    const donePlan = { ...plan, id: "plan-ohne-buch" };
    const done = {
      ...initialCompanionState(donePlan, NOW),
      phase: "done" as const,
      legIndex: donePlan.legs.length - 1,
    };
    render(
      withI18n(
        <CompanionView controller={controller({ plan: donePlan, state: done })} onClose={() => {}} />,
      ),
    );
    expect(screen.queryByTestId("companion-journey")).toBeNull();
  });
});
