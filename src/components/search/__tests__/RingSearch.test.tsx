import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { withI18n } from "@/i18n/testing";
import type { Stop } from "@/domain/stop";
import { RingSearch } from "../RingSearch";

const render = (ui: React.ReactNode) =>
  rtlRender(
    withI18n(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        {ui}
      </QueryClientProvider>,
    ),
  );

const FAVORITES: Stop[] = [
  { id: "1", name: "Bahnhof Bozen", place: "Bozen" },
  { id: "2", name: "Therme Meran", place: "Meran" },
];

/** Der Ring zeigt das Einrasten (~520 ms), bevor er sucht. */
const animation = () => new Promise((resolve) => setTimeout(resolve, 750));

const base = { onShowMask: () => {}, onSearch: () => {}, compact: false, onExpand: () => {} };

describe("RingSearch", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem("sta-mbk:favorites", JSON.stringify(FAVORITES));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ stop: null, departures: [] }), { status: 200 })),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  test("Favorit mit langem Namen: kurzer Name oben, Ort klein darunter", () => {
    /*
      Favoriten liegen mit Orts-Praefix im Speicher („Bozen, Busbahnhof").
      Auf dem Ring steht wie in der Vorschlagsliste nur der Name, der Ort
      darunter (Wunsch 16.12.) — sonst stuende „Bozen" zweimal da.
    */
    window.localStorage.setItem(
      "sta-mbk:favorites",
      JSON.stringify([{ id: "9", name: "Bozen, Busbahnhof", place: "Bozen" }]),
    );
    render(<RingSearch {...base} here={null} />);

    expect(screen.getByRole("button", { name: "Bozen, Busbahnhof" })).toBeInTheDocument();
    expect(screen.getByText("Busbahnhof")).toBeInTheDocument();
    expect(screen.getByText("Bozen")).toBeInTheDocument();
    expect(screen.queryByText("Bozen, Busbahnhof")).not.toBeInTheDocument();
  });

  test("zwei Halte antippen startet die Suche", async () => {
    const onSearch = vi.fn();
    render(<RingSearch {...base} here={null} onSearch={onSearch} />);

    await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    await userEvent.click(screen.getByRole("button", { name: /Therme Meran/ }));
    expect(screen.getByTestId("ring-search")).toHaveAttribute("data-locked", "1");
    await animation();

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][0].id).toBe("1");
    expect(onSearch.mock.calls[0][1].id).toBe("2");
  });

  test("Mein Standort nach Halt: der eigene Standort ist der Start", async () => {
    const onSearch = vi.fn();
    const here: Stop = {
      id: "here",
      name: "Dein Standort",
      place: "",
      coords: "11.35,46.49",
      kind: "location",
    };
    render(<RingSearch {...base} here={here} onSearch={onSearch} />);

    await userEvent.click(screen.getByRole("button", { name: "Mein Standort" }));
    await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    await animation();

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][0].id).toBe("here");
    expect(onSearch.mock.calls[0][1].id).toBe("1");
  });

  test("zugeklappt: die Zeile bleibt sichtbar und klappt den Ring auf", async () => {
    const onExpand = vi.fn();
    render(<RingSearch {...base} here={null} compact onExpand={onExpand} />);

    // Die Kreise bleiben stehen, nur eben in einer Zeile.
    expect(screen.getByTestId("ring-search")).toHaveAttribute("data-compact", "1");
    expect(screen.getByRole("button", { name: /Bahnhof Bozen/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Schnellwahl öffnen" }));
    expect(onExpand).toHaveBeenCalled();
  });

  test("zugeklappt: zwei Kreise in der Zeile starten die Suche", async () => {
    const onSearch = vi.fn();
    render(<RingSearch {...base} here={null} compact onSearch={onSearch} />);

    await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    await userEvent.click(screen.getByRole("button", { name: /Therme Meran/ }));
    await animation();

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][1].id).toBe("2");
  });

  test("Escape zeigt wieder die Suchmaske", async () => {
    const onShowMask = vi.fn();
    render(<RingSearch {...base} here={null} onShowMask={onShowMask} />);
    await userEvent.keyboard("{Escape}");
    expect(onShowMask).toHaveBeenCalled();
  });
});
