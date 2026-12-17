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
    expect(deltas[0]).toHaveStyle({ color: "var(--delay)" });
    const planned = document.querySelector("[data-planned]");
    expect(planned).toHaveTextContent("19:20");
    expect(planned?.className).toContain("text-[var(--ink-muted)]");
  });

  test("das Datums-Kennzeichen sitzt in der Etappenzeile, nicht ueber der Abfahrt", () => {
    /*
      Bernstein heisst in der Zeile „Verspätung" (das +N und das
      Meldungs-Dreieck). Das Datum stand ebenfalls darin, und damit hiess eine
      Farbe zwei Dinge (gemessen 11.12.).

      Seit 17.12. steht es am Ende der Etappenzeile: ueber der Abfahrt schob es
      die grosse Zeit nach unten, waehrend Dauer, Umstiege und Ankunft oben
      blieben — Zeilen mit „Am 02.01" standen schief zu den heutigen.
    */
    const basis = connection().legs[0];
    if (!basis.departure) throw new Error("Fixture ohne Abfahrt");
    const anderesDatum = connection({
      legs: [{ ...basis, departure: { ...basis.departure, date: "2026-01-02" } }],
    });

    render(<ConnectionRow connection={anderesDatum} index={0} selected={false} onSelect={() => {}} />);

    const datum = screen.getByText(/^Am 02\.01$/);
    expect(datum.className).toContain("text-[var(--ink-muted)]");
    expect(datum.className).not.toContain("text-[var(--delay)]");
    // Nicht in der Abfahrts-Spalte (erste Spalte der Zeile), sondern dahinter
    // in der Etappenzeile, hinter der Kette.
    const zeile = screen.getByTestId("connection-row");
    expect(zeile).toContainElement(datum);
    expect(zeile.firstElementChild).not.toContainElement(datum);
    const kette = screen.getByTestId("leg-chain");
    expect(kette.compareDocumentPosition(datum) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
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
