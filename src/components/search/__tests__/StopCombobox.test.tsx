import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen } from "@testing-library/react";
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
});
