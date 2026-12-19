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
  test("aufgeklappt: kompakte Pillen, die sich per Drag and Drop umsortieren lassen", async () => {
    window.localStorage.setItem("fahrplan:favorites", JSON.stringify(STOPS));
    const { container } = render(<FavoriteChips onPick={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "alle 4 Favoriten anzeigen" }));

    const items = [...container.querySelectorAll<HTMLElement>("[data-favorite-id]")];
    expect(items).toHaveLength(4);
    // Kompakte Hoehe (h-9) fuer mehr Pillen je Zeile.
    expect(items[0].firstElementChild).toHaveClass("h-9");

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
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 180, clientY: 10 });

    expect(storedIds()).toEqual(["b", "a", "c", "d"]);
  });
});
