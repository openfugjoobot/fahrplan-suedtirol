import userEvent from "@testing-library/user-event";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SearchSheet } from "../SearchSheet";
import { withI18n } from "@/i18n/testing";

const wrap = (ui: React.ReactNode) =>
  withI18n(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>,
  );

const stop = (id: string, name: string) => ({ id, name, place: "Bozen" }) as never;

describe("SearchSheet", () => {
  test("ohne Suchbutton: ohne Start wird nichts ausgelöst", async () => {
    vi.useFakeTimers();
    const onSubmit = vi.fn();
    render(wrap(<SearchSheet onChange={() => {}} onSubmit={onSubmit} />));

    // Es gibt keinen Submit-Button mehr — gesucht wird automatisch.
    expect(screen.queryByRole("button", { name: /verbindungen suchen/i })).not.toBeInTheDocument();

    vi.advanceTimersByTime(1000);
    expect(onSubmit).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  test("Verkehrsmittel-Chip ist per Tastatur umschaltbar", async () => {
    const onChange = vi.fn();
    render(wrap(<SearchSheet onChange={onChange} onSubmit={() => {}} />));

    const chip = screen.getByRole("button", { name: "Bus" });
    expect(chip).toHaveAttribute("aria-pressed", "true");

    chip.focus();
    await userEvent.keyboard("{Enter}");

    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(onChange).toHaveBeenCalled();
  });

  test("Tipp auf das Formular klappt die Maske auf", () => {
    /*
      Seit 16.12. gibt es keine Pille mehr unter der Maske: aufklappen geht
      ueber den Tipp auf das Formular (onPointerDown), zuklappen ueber den
      Tipp auf die Karte.
    */
    const onExpandRequest = vi.fn();
    const { container } = render(
      wrap(<SearchSheet compact onChange={() => {}} onSubmit={() => {}} onExpandRequest={onExpandRequest} />),
    );

    const form = container.querySelector("form[data-search-form]")!;
    fireEvent.pointerDown(form);
    expect(onExpandRequest).toHaveBeenCalledTimes(1);
  });

  test("kein Griff mehr unter der Maske", () => {
    render(wrap(<SearchSheet onChange={() => {}} onSubmit={() => {}} />));
    expect(screen.queryByRole("button", { name: "Suchmaske öffnen" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Suchmaske schließen" })).not.toBeInTheDocument();
  });

  test("Filter offen: Favoriten bleiben stehen, der Aufrufer hoert vom offenen Feld", async () => {
    /*
      Favoriten kosten Hoehe und waren beim Filtern ausgeblendet.
      Jetzt bleibt der Weg zum Halt stehen — die Sheets unten sind dafuer weg
      (`onTrayOpen`).
    */
    window.localStorage.setItem(
      "fahrplan:favorites",
      JSON.stringify([{ id: "1", name: "Bozen, Waltherplatz", place: "Bozen" }]),
    );
    const onTrayOpen = vi.fn();
    render(
      wrap(<SearchSheet onChange={() => {}} onSubmit={() => {}} onTrayOpen={onTrayOpen} />),
    );

    // Angelegt wird der Filter ueber den Knopf mit dem Filter-Symbol.
    await userEvent.click(screen.getByRole("button", { name: /Filter/ }));

    expect(screen.getByText("Verbindungsart")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Waltherplatz/ }).length).toBeGreaterThan(0);
    expect(onTrayOpen).toHaveBeenLastCalledWith(true);

    // Zuklappen meldet wieder „zu".
    await userEvent.click(screen.getByRole("button", { name: /Filter/ }));
    expect(onTrayOpen).toHaveBeenLastCalledWith(false);
  });

  test("Zuletzt gesucht steht vor der Filterleiste", async () => {
    window.localStorage.setItem(
      "fahrplan:history",
      JSON.stringify([
        {
          from: { id: "1", name: "Bozen, Bahnhof", place: "Bozen" },
          to: { id: "2", name: "Meran, Bahnhof", place: "Meran" },
          at: 1,
        },
      ]),
    );
    render(wrap(<SearchSheet onChange={() => {}} onSubmit={() => {}} />));

    const zuletzt = await screen.findByText("Zuletzt gesucht");
    const bus = screen.getByRole("button", { name: "Bus" });
    expect(
      zuletzt.compareDocumentPosition(bus) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test("leeres Feld zeigt keine zuletzt gesuchten Halte mehr", async () => {
    /*
      Die Vorschlagsliste „Zuletzt gesucht" ist in der Suchmaske
      deaktiviert. Der Halt bleibt im Speicher, taucht aber nicht mehr im
      leeren Feld auf.
    */
    window.localStorage.clear();
    window.localStorage.setItem(
      "fahrplan:stops",
      JSON.stringify([{ id: "77", name: "Kaltern, Bahnhof", place: "Kaltern" }]),
    );
    render(wrap(<SearchSheet onChange={() => {}} onSubmit={() => {}} />));

    await userEvent.click(screen.getByRole("combobox", { name: "Start" }));

    expect(screen.queryByText("Zuletzt gesucht")).not.toBeInTheDocument();
    expect(screen.queryByText("Kaltern, Bahnhof")).not.toBeInTheDocument();
  });

  test("aufgeklappte Verlaufsliste scrollt intern statt ueberzulaufen", async () => {
    window.localStorage.setItem(
      "fahrplan:history",
      JSON.stringify(
        Array.from({ length: 6 }, (_, index) => ({
          from: { id: `a${index}`, name: `Bozen, Halt ${index}`, place: "Bozen" },
          to: { id: `b${index}`, name: `Meran, Ziel ${index}`, place: "Meran" },
          at: index,
        })),
      ),
    );
    render(wrap(<SearchSheet onChange={() => {}} onSubmit={() => {}} />));

    await screen.findByText("Zuletzt gesucht");
    await userEvent.click(
      screen.getByRole("button", { name: /alle 6 zuletzt gesuchten Verbindungen anzeigen/ }),
    );
    const list = screen.getByTestId("history-all");
    expect(list).toHaveClass("max-h-[9.5rem]");
    expect(list).toHaveClass("overflow-y-auto");
  });

  test("Filter offen: Verlauf bleibt sichtbar und der Filterblock scrollt", async () => {
    window.localStorage.setItem(
      "fahrplan:history",
      JSON.stringify([
        {
          from: { id: "1", name: "Bozen, Bahnhof", place: "Bozen" },
          to: { id: "2", name: "Meran, Bahnhof", place: "Meran" },
          at: 1,
        },
      ]),
    );
    render(wrap(<SearchSheet onChange={() => {}} onSubmit={() => {}} />));

    await screen.findByText("Zuletzt gesucht");
    await userEvent.click(screen.getByRole("button", { name: /Filter/ }));

    expect(screen.getByText("Verbindungsart")).toBeInTheDocument();
    expect(screen.getByText("Zuletzt gesucht")).toBeInTheDocument();
    const block = screen.getByText("Verbindungsart").closest("[class*='overflow-y-auto']");
    expect(block).not.toBeNull();
    /*
      Kein vh-Deckel mehr: die Maske endet an der Unterkante des Bildschirms,
      und nur dieses Feld darf schrumpfen (`min-h-0`). Vorher lag hier
      `max-h-[25vh]` — kleiner als der Inhalt, deshalb war der
      Zuruecksetzen-Knopf immer unter der Falz. Am Desktop bleibt der Deckel.
    */
    expect(block?.className).toContain("min-h-0");
    expect(block?.className).not.toContain("max-h-[25vh]");
    expect(block?.className).toContain("md:max-h-[240px]");
    // Der Zuruecksetzen-Knopf steht in der Kopfzeile, nicht unter den Gruppen.
    expect(block).toContainElement(screen.getByRole("button", { name: /zurücksetzen/i }));
  });

  test("vor einer Suche schliesst das offene Filterfeld", async () => {
    /*
      Bleibt das Inline-Feld offen, blendet die App die Ergebnis-Sheets unten
      aus — die Suche liefe ins Leere. Ein Verlaufseintrag startet die Suche
      direkt und muss Uhrzeit/Filter vorher zumachen.
    */
    window.localStorage.setItem(
      "fahrplan:history",
      JSON.stringify([
        {
          from: { id: "1", name: "Bozen, Bahnhof", place: "Bozen" },
          to: { id: "2", name: "Meran, Bahnhof", place: "Meran" },
          at: 1,
        },
      ]),
    );
    const onSubmit = vi.fn();
    const onTrayOpen = vi.fn();
    render(
      wrap(
        <SearchSheet
          onChange={() => {}}
          onSubmit={onSubmit}
          onTrayOpen={onTrayOpen}
        />,
      ),
    );

    await screen.findByText("Zuletzt gesucht");
    await userEvent.click(screen.getByRole("button", { name: /Filter/ }));
    expect(screen.getByText("Verbindungsart")).toBeInTheDocument();
    expect(onTrayOpen).toHaveBeenLastCalledWith(true);

    await userEvent.click(
      screen.getByRole("button", { name: "Bozen, Bahnhof → Meran, Bahnhof" }),
    );
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Verbindungsart")).not.toBeInTheDocument();
    expect(onTrayOpen).toHaveBeenLastCalledWith(false);
  });

  test("Doppelklick auf eine leere Stelle wechselt zur Schnellwahl", () => {
    const onSwitchMode = vi.fn();
    const { container } = render(
      wrap(<SearchSheet onChange={() => {}} onSubmit={() => {}} onSwitchMode={onSwitchMode} />),
    );

    const form = container.querySelector("form[data-search-form]")!;
    fireEvent.doubleClick(form);
    expect(onSwitchMode).toHaveBeenCalledTimes(1);

    // Ein Doppelklick auf ein Bedienelement schaltet NICHT um.
    fireEvent.doubleClick(screen.getByRole("button", { name: "Bus" }));
    expect(onSwitchMode).toHaveBeenCalledTimes(1);
  });

  test("Start und Ziel tauschen meldet getauschte Werte", async () => {
    const onChange = vi.fn();
    render(
      wrap(
        <SearchSheet
          initial={{ from: stop("1", "Bozen"), to: stop("2", "Meran") }}
          onChange={onChange}
          onSubmit={() => {}}
        />,
      ),
    );

    expect(screen.getAllByRole("combobox")[0]).toHaveValue("Bozen");

    await userEvent.click(screen.getByRole("button", { name: /start und ziel tauschen/i }));

    // Kontrolliert: die Maske gibt die getauschten Werte nach außen, der
    // Parent entscheidet über die Anzeige.
    const last = onChange.mock.calls.at(-1)?.[0];
    expect(last.from.name).toBe("Meran");
    expect(last.to.name).toBe("Bozen");
  });

  test("fehlgeschlagene Ortung wird als Statusmeldung angezeigt", () => {
    render(
      wrap(<SearchSheet onChange={() => {}} onSubmit={() => {}} locationError />),
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Standort konnte nicht aktualisiert werden.",
    );
  });
});
