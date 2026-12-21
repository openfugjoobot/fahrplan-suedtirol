import { render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import { describe, expect, test, vi } from "vitest";
import type { Connection } from "@/domain/connection";
import { ConnectionRow } from "../ConnectionRow";

function connection(overrides: Partial<Connection> = {}): Connection {
  return {
    depart: "19:20",
    arrive: "20:02",
    duration: "00:42",
    interchange: 1,
    legs: [
      {
        line: "201",
        product: "Regionalbus",
        destination: "Meran",
        durationMin: 22,
        departure: { name: "Bozen", platform: "A", planned: "19:20", realtime: "19:27", punctuality: { kind: "known", delayMin: 7 }, cancelled: false },
        arrival: { name: "Meran", platform: null, planned: "20:02", realtime: "20:09", punctuality: { kind: "known", delayMin: 7 }, cancelled: false },
        intermediateStops: [],
        mot: "5",
      },
    ],
    ...overrides,
  };
}

describe("ConnectionRow", () => {
  test("Verspätung erscheint als +N in Bernstein, Planzeit klein daneben", () => {
    render(<ConnectionRow connection={connection()} index={0} selected={false} onSelect={() => {}} />);

    // Abfahrt UND Ankunft sind verspätet -> zwei "+7" (groß: Echtzeit, klein: Planzeit).
    const deltas = screen.getAllByText("+7");
    expect(deltas).toHaveLength(2);
    // Der sichtbare "+7" ist `aria-hidden`; die Farbe sitzt am umgebenden Span.
    expect(deltas[0].parentElement).toHaveStyle({ color: "var(--delay)" });
    const planned = document.querySelector("[data-planned]");
    expect(planned).toHaveTextContent("19:20");
    expect(planned?.className).toContain("text-[var(--ink-muted)]");
  });

  test("das Datums-Kennzeichen steht an der Stelle des Echtzeit-Hinweises", () => {
    /*
      Bernstein heisst in der Zeile „Verspätung" (das +N und das
      Meldungs-Dreieck). Das Datum stand ebenfalls darin, und damit hiess eine
      Farbe zwei Dinge (gemessen 11.12.).

      Seit 17.12. steht es unter der Abfahrt, wo sonst „pünktlich"/„+N" steht —
      nicht mehr darüber (das schob die grosse Zeit nach unten) und nicht rechts
      am Band. Ohne Echtzeit ist der Platz frei.
    */
    const basis = connection().legs[0];
    if (!basis.departure || !basis.arrival) throw new Error("Fixture ohne Abfahrt/Ziel");
    const anderesDatum = connection({
      legs: [
        {
          ...basis,
          departure: {
            ...basis.departure,
            date: "2026-01-02",
            realtime: null,
            punctuality: { kind: "unknown" },
          },
          arrival: { ...basis.arrival, realtime: null, punctuality: { kind: "unknown" } },
        },
      ],
    });

    render(<ConnectionRow connection={anderesDatum} index={0} selected={false} onSelect={() => {}} />);

    const datum = screen.getByText(/^Am 02\.01$/);
    expect(datum.className).toContain("text-[var(--ink-muted)]");
    expect(datum.className).not.toContain("text-[var(--delay)]");
    const zeile = screen.getByTestId("connection-row");
    expect(zeile.firstElementChild).toContainElement(datum);
  });

  test("Echtzeit gewinnt gegen das Datum", () => {
    /*
      Beides zur selben Zeit geht nicht: steht eine Prognose an der Abfahrt,
      nimmt sie den Platz ein und das Datum tritt zurueck (Wunsch 17.12.).
    */
    const basis = connection().legs[0];
    if (!basis.departure) throw new Error("Fixture ohne Abfahrt");
    const mitEchtzeit = connection({
      legs: [{ ...basis, departure: { ...basis.departure, date: "2026-01-02" } }],
    });

    render(<ConnectionRow connection={mitEchtzeit} index={0} selected={false} onSelect={() => {}} />);

    expect(screen.queryByText(/^Am 02\.01$/)).not.toBeInTheDocument();
    expect(screen.getAllByText("+7").length).toBeGreaterThan(0);
  });

  test("ohne Echtzeitdaten bleibt die Verspätung leer", () => {
    const withoutRealtime = connection({
      legs: [
        {
          ...connection().legs[0],
          departure: { name: "Bozen", platform: null, planned: "19:20", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
          arrival: { name: "Meran", platform: null, planned: "20:02", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
        },
      ],
    });

    render(<ConnectionRow connection={withoutRealtime} index={0} selected={false} onSelect={() => {}} />);

    expect(screen.queryByText(/Planzeit/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^\+\d/)).not.toBeInTheDocument();
  });

  test("„pünktlich“ steht nur einmal in der Zeile", () => {
    /*
      Vorher trugen Abfahrt UND Ankunft das Wort — bei fünf Zeilen zehnmal
      Grün, und ein echtes „+4" musste sich dagegen behaupten (gemessen
      07.12.).
    */
    const puenktlich = connection({
      legs: [
        {
          ...connection().legs[0],
          departure: { name: "Bozen", platform: "A", planned: "19:20", realtime: "19:20", punctuality: { kind: "known", delayMin: 0 }, cancelled: false },
          arrival: { name: "Meran", platform: null, planned: "20:02", realtime: "20:02", punctuality: { kind: "known", delayMin: 0 }, cancelled: false },
        },
      ],
    });

    render(<ConnectionRow connection={puenktlich} index={0} selected={false} onSelect={() => {}} />);
    expect(screen.getAllByText("pünktlich")).toHaveLength(1);
  });

  test("Ankunft mit Verspätung bleibt sichtbar, auch wenn die Abfahrt pünktlich war", () => {
    const nurAnkunft = connection({
      legs: [
        {
          ...connection().legs[0],
          departure: { name: "Bozen", platform: "A", planned: "19:20", realtime: "19:20", punctuality: { kind: "known", delayMin: 0 }, cancelled: false },
          arrival: { name: "Meran", platform: null, planned: "20:02", realtime: "20:09", punctuality: { kind: "known", delayMin: 7 }, cancelled: false },
        },
      ],
    });

    render(<ConnectionRow connection={nurAnkunft} index={0} selected={false} onSelect={() => {}} />);
    // Abfahrt pünktlich (einmal), Ankunft +7 — die Ankunft ist die Neuigkeit.
    expect(screen.getAllByText("pünktlich")).toHaveLength(1);
    expect(screen.getAllByText("+7")).toHaveLength(1);
  });

  test("das Warndreieck steht links vom Linienband", () => {
    /*
      Wunsch 17.12.: Das Zeichen gehoert zur Verbindung als Ganzes und steht
      vor dem, was die Kette zeigt — als eigenes Flex-Glied, damit die Kette
      nicht darueber scrollt.
    */
    const mitHinweis = connection({
      legs: [
        {
          ...connection().legs[0],
          notices: [{ type: "tripInfo", title: "Sperre", html: "<p>Sperre</p>" }],
        },
      ],
    });
    render(<ConnectionRow connection={mitHinweis} index={0} selected={false} onSelect={() => {}} />);

    const dreieck = screen.getByRole("img", { name: "Meldungen zur Verbindung" });
    const kette = screen.getByTestId("leg-chain");
    expect(dreieck.compareDocumentPosition(kette) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  test("die Zeile nennt Dauer und Verspätung ausgeschrieben", () => {
    /*
      Sichtbar stehen "42 min" und "+7". Screenreader sollen "42 Minuten"
      bzw. "Verspätung 7 Minuten" hören — nicht eine Uhrzeit und eine nackte
      Zahl. Der sichtbare Text ist dafür `aria-hidden`.
    */
    render(<ConnectionRow connection={connection()} index={0} selected={false} onSelect={() => {}} />);
    const zeile = screen.getByTestId("connection-row");
    expect(zeile).toHaveAccessibleName(/42 Minuten/);
    expect(zeile).toHaveAccessibleName(/Verspätung 7 Minuten/);
    // Die grossen Zeiten bekommen ihren Bezug, nicht nur die nackte Zahl.
    expect(zeile).toHaveAccessibleName(/Abfahrt 19:27/);
    expect(zeile).toHaveAccessibleName(/Ankunft 20:09/);
  });

  test("die Zeile öffnet die Details mit einem einzigen Tipp", async () => {
    const onSelect = vi.fn();
    render(<ConnectionRow connection={connection()} index={2} selected={false} onSelect={onSelect} />);

    await screen.getByTestId("connection-row").click();
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  test("der schmale Desktop-Pfeil ist entfallen", () => {
    render(<ConnectionRow connection={connection()} index={0} selected={false} onSelect={() => {}} />);
    expect(screen.queryByTestId("connection-open")).not.toBeInTheDocument();
    expect(screen.getByTestId("connection-row")).toHaveAttribute("aria-haspopup", "dialog");
  });

  test("die gewählte Zeile zeigt rechts weder Pfeil noch Balken", () => {
    const { rerender } = render(
      <ConnectionRow connection={connection()} index={0} selected={false} onSelect={() => {}} />,
    );
    expect(screen.queryByTestId("connection-share")).not.toBeInTheDocument();

    // Auch ausgewaehlt bleibt die Zeile ohne Pfeil/Trennlinie — die Zeile
    // selbst fuehrt schon in die Details.
    rerender(<ConnectionRow connection={connection()} index={0} selected onSelect={() => {}} />);
    expect(screen.queryByTestId("connection-share")).not.toBeInTheDocument();
  });
});
