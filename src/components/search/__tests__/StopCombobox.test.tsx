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
    /*
      Der Stern steht NEBEN dem `option`-Knopf, nicht darin: verschachtelte
      Bedienelemente waren invalides HTML. Gesucht wird deshalb in der Zeile
      (`li`), nicht im Option-Knoten.
    */
    const zeile = (text: string) => {
      const option = screen.getAllByRole("option").find((el) => el.textContent?.includes(text));
      if (!option?.closest("li")) throw new Error(`Zeile ${text} fehlt`);
      return option.closest("li") as HTMLElement;
    };

    await userEvent.click(within(zeile("Neumarkt, Hauptplatz 1")).getByRole("button", { name: "Zu Favoriten hinzufügen" }));
    await userEvent.click(within(zeile("Auer")).getByRole("button", { name: "Zu Favoriten hinzufügen" }));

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
      within(zeile("Auer")).getByRole("button", { name: "Aus Favoriten entfernen" }),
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
    const stern = within(option.closest("li") as HTMLElement).getByRole("button", {
      name: "Höchstens 10 Favoriten speicherbar",
    });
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

  test("Fokus allein oeffnet keine Vorschlagsliste", async () => {
    /*
      Vorgabe 22.12.: In der Suchmaske soll beim Antippen kein Kasten
      aufgehen — das Bild war zu unruhig. Die Liste erscheint erst beim
      Tippen. Vorher meldete das Feld beim Fokus `aria-expanded="true"` und
      zog eine leere Listbox auf (EFA sucht erst ab drei Zeichen).
    */
    render(wrap(<StopCombobox label="Start" placeholder="Wo bist du?" value={null} onChange={() => {}} />));

    const feld = screen.getByRole("combobox", { name: "Start" });
    await userEvent.click(feld);

    expect(feld).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  test("unter drei Zeichen: Hinweis statt Liste, ab drei Zeichen Treffer", async () => {
    render(wrap(<StopCombobox label="Start" placeholder="Wo bist du?" value={null} onChange={() => {}} />));

    const feld = screen.getByRole("combobox", { name: "Start" });
    await userEvent.type(feld, "ba");

    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(screen.getByText("Mindestens 3 Zeichen")).toBeInTheDocument();
    expect(feld).toHaveAttribute("aria-expanded", "false");
    // Der Hinweis haengt am Feld, damit Screenreader ihn mitlesen.
    expect(feld.getAttribute("aria-describedby")).toBe(
      screen.getByText("Mindestens 3 Zeichen").id,
    );

    await userEvent.type(feld, "h");
    await screen.findAllByRole("option");
    expect(feld).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByText("Mindestens 3 Zeichen")).not.toBeInTheDocument();
  });

  test("Enter ohne Markierung nimmt den ersten Treffer", async () => {
    /*
      Das Feld ist kein Absende-Formular: Wer tippt und Enter drueckt, meint
      den naechstliegenden Vorschlag. Vorher passierte nichts.
    */
    const onSelect = vi.fn();
    render(wrap(<StopCombobox label="Start" placeholder="Wo bist du?" value={null} onChange={onSelect} />));

    await userEvent.type(screen.getByRole("combobox", { name: "Start" }), "Bahnhof Bo");
    await screen.findAllByRole("option");
    await userEvent.keyboard("{Enter}");

    // Beim Tippen meldet das Feld `null`; der letzte Aufruf ist die Wahl.
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "1" }));
  });

  test("kein falsches „Keine Haltestelle gefunden\" waehrend des Debounce", async () => {
    /*
      Zwischen dem dritten Zeichen und der Anfrage liegen 300 ms. Vorher stand
      in diesem Fenster schon der Leerzustand, obwohl noch gar nicht gesucht
      war — ein Flackern, das wie ein Fehler aussah.
    */
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ stops: [] }), { status: 200 })),
    );
    render(wrap(<StopCombobox label="Start" placeholder="Wo bist du?" value={null} onChange={() => {}} />));

    await userEvent.type(screen.getByRole("combobox", { name: "Start" }), "xyz");

    expect(screen.getByRole("status")).toHaveTextContent("Suche…");
    expect(screen.queryByText("Keine Haltestelle gefunden")).not.toBeInTheDocument();
    expect(await screen.findByText("Keine Haltestelle gefunden")).toBeInTheDocument();
  });

  test("die Liste ist flach: hoechstens sechs Treffer, keine Gruppenkoepfe", async () => {
    /*
      Vorher standen bis zu acht Treffer JE Art in einem 320-px-Kasten (32
      Zeilen). Jetzt sechs Zeilen nach EFA-quality — ohne die vier
      Ueberschriften, die fast die halbe Karte belegten.
    */
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              stops: [
                ...Array.from({ length: 8 }, (_, i) => ({
                  id: `s${i}`,
                  name: `Halt ${i}`,
                  place: "Bozen",
                  kind: "stop",
                })),
                ...Array.from({ length: 8 }, (_, i) => ({
                  id: `a${i}`,
                  name: `Adresse ${i}`,
                  place: "Bozen",
                  kind: "address",
                })),
              ],
            }),
            { status: 200 },
          ),
      ),
    );
    render(wrap(<StopCombobox label="Start" placeholder="Wo bist du?" value={null} onChange={() => {}} />));

    await userEvent.type(screen.getByRole("combobox", { name: "Start" }), "Bozen");
    const optionen = await screen.findAllByRole("option");

    expect(optionen).toHaveLength(6);
    expect(screen.queryByText("Haltestellen")).not.toBeInTheDocument();
    expect(screen.queryByText("Adressen")).not.toBeInTheDocument();
    // Die Art steht klein in der zweiten Zeile, nicht als Gruppenkopf.
    expect(optionen[0]).toHaveTextContent("Bozen · Haltestelle");
  });
});
