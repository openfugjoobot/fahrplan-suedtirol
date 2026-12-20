import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen, within } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { StopCombobox } from "../StopCombobox";

const STOPS = [
  { id: "1", name: "Bahnhof Bozen", place: "Bozen" },
  { id: "2", name: "Busbahnhof Bozen", place: "Bozen" },
  { id: "3", name: "Meran, Therme", place: "Meran" },
];

function mockApi() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ stops: STOPS }), { status: 200 })),
  );
}

function wrap(ui: React.ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>
  );
}

describe("StopCombobox", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockApi();
  });
  afterEach(() => vi.unstubAllGlobals());

  test("Pfeiltasten verschieben die aktive Option, Enter wählt sie", async () => {
    const onSelect = vi.fn();
    render(wrap(<StopCombobox label="Start" placeholder="Wo bist du?" value={null} onChange={onSelect} />));

    const input = screen.getByRole("combobox", { name: "Start" });
    await userEvent.type(input, "Bahnhof Bo");

    const options = await screen.findAllByRole("option");
    expect(options.length).toBe(3);

    await userEvent.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);

    await userEvent.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-activedescendant", options[1].id);

    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "2" }));
    expect(input).toHaveValue("Busbahnhof Bozen");
  });

  test("Löschen-X steht vor dem GPS-Knopf", () => {
    /*
      Beide Aktionen sitzen am rechten Feldrand. Reihenfolge (13.12.): erst das
      X, dann die Ortung — vorher stand die Ortung links vom X.
    */
    const stop = { id: "1", name: "Bahnhof Bozen", place: "Bozen" };
    render(
      wrap(
        <StopCombobox
          label="Start"
          placeholder="Wo bist du?"
          value={stop}
          onChange={() => {}}
          onLocate={() => {}}
        />,
      ),
    );
    const clear = screen.getByRole("button", { name: /löschen/i });
    const locate = screen.getByRole("button", { name: /aktuelle position/i });
    // DOCUMENT_POSITION_FOLLOWING: locate kommt im DOM nach clear.
    expect(clear.compareDocumentPosition(locate) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test("Adresse und Straße lassen sich als Favorit speichern", async () => {
    /*
      Wunsch 17.12.: Auch Adressen und Straßen sollen Favoriten werden — nicht
      nur Haltestellen. Bisher fehlte fuer beide der Stern in der Vorschlagsliste.
    */
    const PLACES = [
      { id: "streetID:28:1", name: "Neumarkt, Hauptplatz 1", place: "Neumarkt", kind: "address" },
      { id: "streetID:67::", name: "Hauptplatz", place: "Auer", kind: "street" },
      { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", kind: "stop" },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ stops: PLACES }), { status: 200 })),
    );
    render(wrap(<StopCombobox label="Ziel" placeholder="Wohin?" value={null} onChange={() => {}} />));

    await userEvent.type(screen.getByRole("combobox", { name: "Ziel" }), "Hauptplatz");
    await screen.findAllByRole("option");
    const option = (text: string) => screen.getAllByRole("option").find((el) => el.textContent?.includes(text))!;

    await userEvent.click(within(option("Neumarkt, Hauptplatz 1")).getByRole("button", { name: "Zu Favoriten hinzufügen" }));
    await userEvent.click(within(option("Auer")).getByRole("button", { name: "Zu Favoriten hinzufügen" }));

    const saved = JSON.parse(window.localStorage.getItem("fahrplan:favorites") ?? "[]") as Array<{
      id: string;
      kind?: string;
    }>;
    expect(saved).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "streetID:28:1", kind: "address" }),
        expect.objectContaining({ id: "streetID:67::", kind: "street" }),
      ]),
    );
    // Stern ist jetzt gefüllt und heisst „entfernen".
    expect(
      within(option("Auer")).getByRole("button", { name: "Aus Favoriten entfernen" }),
    ).toBeInTheDocument();
  });

  test("bei zehn Favoriten ist der Stern gesperrt", async () => {
    window.localStorage.setItem(
      "fahrplan:favorites",
      JSON.stringify(
        Array.from({ length: 10 }, (_, i) => ({
          id: `fav-${i}`,
          name: `Halt ${i}`,
          place: "Bozen",
        })),
      ),
    );
    render(wrap(<StopCombobox label="Start" placeholder="Wo bist du?" value={null} onChange={() => {}} />));
    await userEvent.type(screen.getByRole("combobox", { name: "Start" }), "Bahnhof Bo");
    const option = (await screen.findAllByRole("option"))[0];
    const stern = within(option).getByRole("button", { name: "Höchstens 10 Favoriten speicherbar" });
    expect(stern).toBeDisabled();
  });

  test("Escape schließt die Liste, ohne eine Auswahl zu treffen", async () => {
    const onSelect = vi.fn();
    render(wrap(<StopCombobox label="Ziel" placeholder="Wohin?" value={null} onChange={onSelect} />));

    await userEvent.type(screen.getByRole("combobox", { name: "Ziel" }), "Bahnhof Bo");
    await screen.findAllByRole("option");

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    // Tippen setzt die Auswahl zurück (onChange(null)), Escape darf nichts auswählen.
    expect(onSelect).not.toHaveBeenCalledWith(expect.objectContaining({ id: expect.any(String) }));
  });

  test("zeigt im leeren Feld nur EINEN zuletzt gesuchten Halt", async () => {
    /*
      Wunsch 20.12.: vorher standen bis zu drei Eintraege im Verlauf des leeren
      Feldes und deckten ein gutes Stueck der Karte zu.
    */
    const recent = [
      { id: "1", name: "Bahnhof Bozen", place: "Bozen" },
      { id: "2", name: "Therme Meran", place: "Meran" },
      { id: "3", name: "Kaltern, Bahnhof", place: "Kaltern" },
    ];
    render(
      wrap(
        <StopCombobox
          label="Start"
          placeholder="Wo bist du?"
          value={null}
          recentStops={recent}
          onChange={() => {}}
        />,
      ),
    );

    await userEvent.click(screen.getByRole("combobox", { name: "Start" }));

    const optionen = await screen.findAllByRole("option");
    expect(optionen).toHaveLength(1);
    expect(optionen[0]).toHaveTextContent("Bahnhof Bozen");
    // Neueste zuerst: der zweite und dritte Halt tauchen nicht auf.
    expect(screen.queryByText("Therme Meran")).not.toBeInTheDocument();
  });
});
