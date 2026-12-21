import { describe, it, expect, vi } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import userEvent from "@testing-library/user-event";
import { DetailRail } from "../DetailRail";
import type { Connection } from "@/domain/connection";

/** Zwischenhalte im neuen Format (Name genuegt hier). */
const zwischen = (...namen: string[]) => namen.map((name) => ({ name, time: null, delayMin: null }));

const connection: Connection = {
  depart: "11:35",
  arrive: "12:15",
  duration: "00:40",
  interchange: 0,
  legs: [
    {
      line: "R 17149",
      product: "Regionalzug",
      /* EFA liefert die Gattung als `mode.type`; 0 = Zug. */
      modeType: "0",
      destination: "Meran",
      durationMin: 40,
      departure: { name: "Bozen, Bahnhof", platform: "4", planned: "11:35", realtime: "11:35", punctuality: { kind: "known", delayMin: 0 }, cancelled: false },
      arrival: { name: "Meran, Bahnhof", platform: "1", planned: "12:15", realtime: "12:15", punctuality: { kind: "known", delayMin: 0 }, cancelled: false },
      intermediateStops: zwischen("Bozen Süd", "Leifers", "Auer"),
    },
  ],
};

describe("DetailRail", () => {
  it("renders departure and arrival stops", () => {
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    expect(screen.getByText("Bozen, Bahnhof")).toBeInTheDocument();
    expect(screen.getByText("Meran, Bahnhof")).toBeInTheDocument();
  });

  it("nennt das Fahrtziel ohne das Wort Richtung", () => {
    // Wunsch 20.12.: Liniennummer und Ziel genuegen; „Richtung" kostet in der
    // schmalen Spalte nur Platz.
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    expect(screen.getByText("Meran", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText(/Richtung/)).not.toBeInTheDocument();
  });

  it("markiert einen uebersprungenen Zwischenhalt", () => {
    const mitAusfall: Connection = {
      ...connection,
      legs: [
        {
          ...connection.legs[0],
          intermediateStops: [
            { name: "Auer, Heide", time: "19:14", delayMin: null, skipped: true },
          ],
        },
      ],
    };
    render(<DetailRail connection={mitAusfall} onClose={vi.fn()} />);
    expect(screen.getByText("fällt aus")).toBeInTheDocument();
  });

  it("haelt die Preiszeile im Kopf, auch bevor der Preis da ist", () => {
    /*
      Der Preis kommt asynchron. Ohne feste Zeile wuchs der Kopf beim
      Eintreffen und schob den Inhalt nach unten (gemeldet 18.12.).
    */
    const { unmount } = render(<DetailRail connection={connection} onClose={vi.fn()} />);
    expect(screen.getByTestId("detail-fare-slot")).toBeInTheDocument();
    expect(screen.queryByTestId("detail-fare")).toBeNull();
    unmount();

    render(
      <DetailRail
        connection={connection}
        onClose={vi.fn()}
        fare={{ value: 1.09, kind: "flex2" }}
        fareKindLabel="Pass Flex 2"
        onOpenFares={vi.fn()}
      />,
    );
    expect(screen.getByTestId("detail-fare-slot")).toBeInTheDocument();
    expect(screen.getByTestId("detail-fare")).toBeInTheDocument();
    /*
      Der Preis trifft asynchron ein. Als Live-Region wird er Screenreadern
      gemeldet, sobald er da ist — vorher kam er still.
    */
    expect(screen.getByTestId("detail-fare-slot")).toHaveAttribute("role", "status");
    expect(screen.getByTestId("detail-fare-slot")).toHaveAttribute("aria-live", "polite");
  });

  it("Bussteig heisst „Steig“, Bahnsteig „Gleis“", () => {
    /*
      Vorher stand fuer JEDE Gattung „Gleis {platform}" (Detail) — in den
      Abfahrten hiess derselbe Bussteig C aber „Steig C" (gemessen 07.12.).
      Bus 201 (mode.type 3) -> Steig, Zug -> Gleis.
    */
    const bus: Connection = {
      ...connection,
      legs: [
        {
          ...connection.legs[0],
          line: "201",
          product: "Regionalbus",
          modeType: "3",
          departure: {
            name: "Bozen, Bahnhof",
            platform: "C",
            planned: "11:35",
            realtime: "11:35",
            punctuality: { kind: "known", delayMin: 0 },
            cancelled: false,
          },
        },
      ],
    };

    const { unmount } = render(<DetailRail connection={bus} onClose={vi.fn()} />);
    expect(screen.getByText("Steig C")).toBeInTheDocument();
    expect(screen.queryByText("Gleis C")).toBeNull();
    unmount();

    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    expect(screen.getByText("Gleis 4")).toBeInTheDocument();
  });

  it("klappt die Zwischenhalte der ersten ÖV-Etappe sofort auf", () => {
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    // Ohne Klick sichtbar: der Verlauf der ersten ÖV-Etappe ist der Grund,
    // warum man das Detail öffnet.
    expect(screen.getByText("Leifers")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Zwischenhalte verbergen/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("lässt sich die Zwischenhalte wieder zuklappen", async () => {
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: /Zwischenhalte verbergen/ }));
    expect(screen.queryByText("Leifers")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /3 Zwischenhalte anzeigen/ }));
    expect(screen.getByText("Leifers")).toBeInTheDocument();
  });

  it("überspringt einen führenden Fußweg und öffnet die erste ÖV-Etappe", () => {
    const mitFussweg: Connection = {
      ...connection,
      legs: [
        {
          ...connection.legs[0],
          line: "",
          product: "Fußweg",
          modeType: "99",
          durationMin: 5,
          intermediateStops: [],
        },
        connection.legs[0],
      ],
    };
    render(<DetailRail connection={mitFussweg} onClose={vi.fn()} />);
    expect(screen.getByText("Leifers")).toBeInTheDocument();
  });

  it("öffnet nur die erste ÖV-Etappe, nicht spätere", () => {
    const zweiteEtappe: Connection["legs"][number] = {
      ...connection.legs[0],
      line: "201",
      product: "Regionalbus",
      modeType: "3",
      intermediateStops: zwischen("Meran, Zentrum", "Meran, Therme"),
    };
    const mitUmstieg: Connection = {
      ...connection,
      interchange: 1,
      legs: [connection.legs[0], zweiteEtappe],
    };
    render(<DetailRail connection={mitUmstieg} onClose={vi.fn()} />);
    expect(screen.getByText("Leifers")).toBeInTheDocument();
    expect(screen.queryByText("Meran, Therme")).toBeNull();
  });

  it("gibt den Etappen-Index beim Tipp auf einen Leg weiter", async () => {
    const onFocusLeg = vi.fn();
    render(<DetailRail connection={connection} onClose={vi.fn()} onFocusLeg={onFocusLeg} />);
    /*
      Kein eigenes `aria-label` mehr: der Knopf ist die Kopfzeile der Etappe,
      sein Name ist der sichtbare Inhalt (Linie, Ort, Zeit — WCAG 2.5.3).
      Angesprochen wird er ueber seine Rolle innerhalb der Etappenkarte.
    */
    // Der Kopf-Knopf ist der einzige mit `aria-pressed` (Fokus-Zustand).
    await userEvent.click(screen.getAllByRole("button").find((b) => b.hasAttribute("aria-pressed"))!);
    expect(onFocusLeg).toHaveBeenCalledWith(0);
  });

  it("Etappen greifen im kleinen Blatt nicht — erst nach dem Aufziehen", async () => {
    /*
      Gemeldet: bei `peek` liessen sich die Etappen durchklicken, obwohl das
      Blatt erst aufgehen sollte. Ein Tipp auf eine Zeile soll das Blatt
      aufziehen, nicht die Karte auf eine Etappe zoomen — sonst ist beides
      gleichzeitig passiert und man sieht nichts davon.
    */
    const onFocusLeg = vi.fn();
    render(<DetailRail connection={connection} onClose={vi.fn()} onFocusLeg={onFocusLeg} sheetSnap="peek" />);
    const kopf = screen.getAllByRole("button").find((b) => b.hasAttribute("aria-pressed"))!;
    expect(kopf).toBeDisabled();
    await userEvent.click(kopf);
    expect(onFocusLeg).not.toHaveBeenCalled();
  });

  it("im grossen Blatt greifen die Etappen wieder", async () => {
    const onFocusLeg = vi.fn();
    render(<DetailRail connection={connection} onClose={vi.fn()} onFocusLeg={onFocusLeg} sheetSnap="full" />);
    const kopf = screen.getAllByRole("button").find((b) => b.hasAttribute("aria-pressed"))!;
    expect(kopf).toBeEnabled();
    await userEvent.click(kopf);
    expect(onFocusLeg).toHaveBeenCalledWith(0);
  });

  it("hebt die fokussierte Etappe hervor", () => {
    const { getByTestId } = render(
      <DetailRail connection={connection} onClose={vi.fn()} onFocusLeg={vi.fn()} focusedLeg={0} />,
    );
    expect(getByTestId("leg-card").className).toContain("ring-[var(--brand)]");
  });

  it("macht ohne onFocusLeg keine Knöpfe aus den Etappen (reine Anzeige)", () => {
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    expect(screen.queryAllByRole("button").some((b) => b.hasAttribute("aria-pressed"))).toBe(false);
  });

  it("closes through the button", async () => {
    const onClose = vi.fn();
    render(<DetailRail connection={connection} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: /Details schließen/ }));
    expect(onClose).toHaveBeenCalled();
  });

  it("zentriert die Perlen aller Halte auf die jeweilige Textzeile", () => {
    const { container } = render(<DetailRail connection={connection} onClose={vi.fn()} />);
    const start = screen.getByTestId("timeline-node-start");
    const end = screen.getByTestId("timeline-node-end");
    expect(start.style.marginTop).toBe("0.25rem");
    expect(end.style.marginTop).toBe("0.25rem");

    const zwischenteile = [...container.querySelectorAll("li")].filter((li) =>
      li.textContent?.includes("Leifers"),
    );
    expect(zwischenteile).toHaveLength(1);
    const zwischendot = zwischenteile[0].querySelector(".fp-node-in") as HTMLElement;
    expect(zwischendot.style.marginTop).toBe("0.5rem");
  });

  it("setzt „pünktlich“ eng unter die Echtzeit", () => {
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    const punctual = screen.getAllByText("pünktlich")[0];
    expect(punctual.className).toContain("block");
    expect(punctual.className).toContain("leading-none");
  });

  it("markiert Start und Ziel wie auf der Karte: Start als Ring, Ziel gefüllt", () => {
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    const start = screen.getByTestId("timeline-node-start");
    const end = screen.getByTestId("timeline-node-end");
    /*
      Karte: Start = offener Ring mit Brand-Rand (heller Kern), Ziel = gefüllter
      Brand-Punkt. Am 25.10. getauscht — vorher war es umgekehrt.
    */
    expect(start.className).toContain("border-[var(--brand)]");
    expect(start.className).toContain("border-[3px]");
    expect(start.className).toContain("bg-[var(--surface)]");
    expect(end.className).toContain("bg-[var(--brand)]");
    // Halo wie der Rand der Kartenpunkte.
    expect(end.className).toContain("ring-[3px]");
  });

  it("jede Teilstrecke hat ihre eigene Karte, ohne Farbbalken", () => {
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    const legs = screen.getAllByTestId("leg-card");
    expect(legs).toHaveLength(1);
    // Der farbige Rand an der Karte war zu laut — bewusst wieder entfernt.
    expect(screen.queryByTestId("leg-bar")).toBeNull();
  });

  it("zeigt am Umstieg eine Lücke statt einer durchgehenden Achse", () => {
    const withTransfer: Connection = {
      ...connection,
      interchange: 1,
      legs: [
        connection.legs[0],
        {
          ...connection.legs[0],
          line: "201",
          product: "Regionalbus",
          departure: {
            ...connection.legs[0].departure,
            name: "Meran, Bahnhof",
            platform: "1",
            planned: "12:15",
            realtime: "12:15",
            punctuality: { kind: "known", delayMin: 0 },
            cancelled: false,
          },
          arrival: {
            ...connection.legs[0].arrival,
            name: "Meran, Zentrum",
            platform: null,
            planned: "12:30",
            realtime: "12:30",
            punctuality: { kind: "known", delayMin: 0 },
            cancelled: false,
          },
          intermediateStops: [],
        },
      ],
    };
    render(<DetailRail connection={withTransfer} onClose={vi.fn()} />);
    expect(screen.getByTestId("timeline-gap")).toBeInTheDocument();
  });

  it("bietet den Fahrtbegleiter an, wenn ein Handler da ist", async () => {
    const onStart = vi.fn();
    render(
      <DetailRail connection={connection} onClose={vi.fn()} onStartCompanion={onStart} />,
    );
    await userEvent.click(screen.getByTestId("detail-companion"));
    expect(onStart).toHaveBeenCalledWith(connection);
  });

  it("zeigt den Begleiter-Knopf ohne Handler nicht", () => {
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    expect(screen.queryByTestId("detail-companion")).toBeNull();
  });
});
