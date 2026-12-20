import { beforeEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import { FavoriteChips } from "../FavoriteChips";
import type { Stop } from "@/domain/stop";

const STOPS: Stop[] = [
  { id: "a", name: "Brixen, Bahnhof Brixen", place: "Brixen" },
  { id: "b", name: "Bozen, Gericht", place: "Bozen" },
  { id: "c", name: "Leifers, Schulen", place: "Leifers" },
  { id: "d", name: "Meran, Bahnhof", place: "Meran" },
];

beforeEach(() => {
  window.localStorage.clear();
});

function storedIds() {
  return (JSON.parse(window.localStorage.getItem("fahrplan:favorites") ?? "[]") as Stop[]).map(
    (stop) => stop.id,
  );
}

describe("FavoriteChips", () => {
  test("aufgeklappt: Kugeln mit Label rechts, die sich per Drag and Drop umsortieren lassen", async () => {
    window.localStorage.setItem("fahrplan:favorites", JSON.stringify(STOPS));
    const { container } = render(<FavoriteChips onPick={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "alle 4 Favoriten anzeigen" }));

    const items = [...container.querySelectorAll<HTMLElement>("[data-favorite-id]")];
    expect(items).toHaveLength(4);
    // Die aufgeklappte Liste bleibt begrenzt und scrollt intern, statt die
    // ganze Suchmaske in die Blaetter darunter zu schieben.
    expect(items[0].parentElement).toHaveClass("max-h-[9.5rem]");
    expect(items[0].parentElement).toHaveClass("overflow-y-auto");
    // Aufgeklappt als umbrechendes Raster, nicht eine lange Einzelspalte.
    expect(items[0].parentElement?.className).toContain("grid-cols-[repeat(auto-fill,minmax(min(100%,8rem),1fr))]");
    // Kugel wie in der zugeklappten Schnellwahl mit vielen Kreisen (size-10).
    const kugel = items[0].querySelector<HTMLElement>(".size-10");
    expect(kugel).not.toBeNull();
    expect(kugel).toHaveClass("rounded-full");
    expect(items[0]).toHaveTextContent("Bahnhof Brixen");
    expect(items[0]).toHaveTextContent("Brixen");
    // Label steht rechts neben der Kugel, nicht darunter.
    const text = items[0].querySelector<HTMLElement>(".truncate");
    expect(text).not.toBeNull();
    expect(
      kugel!.compareDocumentPosition(text!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Zwei Zeilen: a links oben, b rechts oben, c/d unten.
    const rects = [
      { left: 0, top: 0, width: 150, height: 40, right: 150, bottom: 40 },
      { left: 160, top: 0, width: 150, height: 40, right: 310, bottom: 40 },
      { left: 0, top: 50, width: 150, height: 40, right: 150, bottom: 90 },
      { left: 160, top: 50, width: 150, height: 40, right: 310, bottom: 90 },
    ];
    items.forEach((item, index) => {
      vi.spyOn(item, "getBoundingClientRect").mockReturnValue({
        ...rects[index],
        x: rects[index].left,
        y: rects[index].top,
        toJSON: () => ({}),
      } as DOMRect);
    });

    fireEvent.pointerDown(items[0], { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 180, clientY: 10 });

    // Waehrend des Ziehens haengt eine eigene Karte am Finger; die Quelle
    // bleibt nur als Platzhalter stehen.
    const ghost = screen.getByTestId("favorite-drag-ghost");
    expect(ghost.style.transform).toContain("translate3d(170px, 0px, 0)");
    expect(items[0]).toHaveAttribute("data-dragging", "true");

    fireEvent.pointerUp(window, { pointerId: 1, clientX: 180, clientY: 10 });

    expect(storedIds()).toEqual(["b", "a", "c", "d"]);
    // Beim Loslassen verschwindet die schwebende Karte wieder.
    expect(screen.queryByTestId("favorite-drag-ghost")).toBeNull();
    expect(items[0]).not.toHaveAttribute("data-dragging");
  });
});
