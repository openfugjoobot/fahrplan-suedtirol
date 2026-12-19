import { beforeAll, describe, expect, test, vi } from "vitest";
import { fireEvent, render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import { DragSheet } from "@/components/ui/DragSheet";

beforeAll(() => {
  // jsdom kennt requestAnimationFrame nicht zuverlässig; der Test will den
  // Höhen-Wert nicht animieren, sondern sofort sehen.
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
});

/** Karte/Sheet mit messbarer Höhe (jsdom liefert sonst 0). */
function sheetWithHeight(height = 300) {
  const sheet = screen.getByTestId("drag-sheet");
  vi.spyOn(sheet, "getBoundingClientRect").mockReturnValue({
    height,
    width: 390,
    x: 8,
    y: 500,
    top: 500,
    left: 8,
    bottom: 500 + height,
    right: 398,
    toJSON: () => ({}),
  } as DOMRect);
  return sheet;
}

function drag(
  sheet: HTMLElement,
  from: { x: number; y: number },
  to: { x: number; y: number },
  target: Element = sheet,
) {
  fireEvent.pointerDown(target, { button: 0, pointerId: 1, clientX: from.x, clientY: from.y });
  fireEvent.pointerMove(sheet, { pointerId: 1, clientX: to.x, clientY: to.y });
  fireEvent.pointerUp(sheet, { pointerId: 1, clientX: to.x, clientY: to.y });
}

describe("DragSheet", () => {
  test("Stufe kommt von außen und wird gemeldet", () => {
    const onSnapChange = vi.fn();
    render(
      <DragSheet snap="peek" onSnapChange={onSnapChange}>
        <p>Inhalt</p>
      </DragSheet>,
    );
    expect(onSnapChange).toHaveBeenCalledWith("peek");
  });

  test("Ziehen irgendwo im Inhalt folgt dem Finger und rastet auf full", () => {
    const onSnapSettled = vi.fn();
    render(
      <DragSheet snap="peek" onSnapSettled={onSnapSettled}>
        <p>Inhalt</p>
      </DragSheet>,
    );
    const sheet = sheetWithHeight(300);
    const text = screen.getByText("Inhalt");
    drag(sheet, { x: 100, y: 600 }, { x: 100, y: 200 }, text);
    expect(onSnapSettled).toHaveBeenCalledWith("full");
  });

  test("ein Tipp auf Inhalt hebt das Blatt nicht mehr schlagartig an", () => {
    const onSnapSettled = vi.fn();
    render(
      <DragSheet snap="peek" onSnapSettled={onSnapSettled}>
        <p>Inhalt</p>
      </DragSheet>,
    );
    const sheet = sheetWithHeight(300);
    const text = screen.getByText("Inhalt");
    fireEvent.pointerDown(text, { button: 0, pointerId: 1, clientX: 100, clientY: 600 });
    fireEvent.pointerUp(sheet, { pointerId: 1, clientX: 100, clientY: 600 });
    expect(onSnapSettled).not.toHaveBeenCalled();
  });

  test("Knöpfe behalten ihre Aktion — dort beginnt keine Zieh-Geste", () => {
    const onSnapSettled = vi.fn();
    const onClick = vi.fn();
    render(
      <DragSheet snap="peek" onSnapSettled={onSnapSettled}>
        <button type="button" onClick={onClick}>
          Knopf
        </button>
      </DragSheet>,
    );
    const sheet = sheetWithHeight(300);
    const button = screen.getByRole("button", { name: "Knopf" });
    drag(sheet, { x: 100, y: 600 }, { x: 100, y: 200 }, button);
    expect(onSnapSettled).not.toHaveBeenCalled();

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test("ausdruecklich als Ziehflaeche markierte Knoepfe (Meldungs-Streifen) ziehen das Blatt", async () => {
    const onSnapSettled = vi.fn();
    const onClick = vi.fn();
    render(
      <DragSheet snap="peek" onSnapSettled={onSnapSettled}>
        <button type="button" data-sheet-drag="" onClick={onClick}>
          Meldung
        </button>
      </DragSheet>,
    );
    const sheet = sheetWithHeight(300);
    const button = screen.getByRole("button", { name: "Meldung" });
    drag(sheet, { x: 100, y: 600 }, { x: 100, y: 200 }, button);
    expect(onSnapSettled).toHaveBeenCalledWith("full");

    // Nach der Zieh-Geste ist der nachlaufende Klick geschluckt; ein neuer
    // Tipp (keine Bewegung) bleibt ein normaler Klick.
    await new Promise((resolve) => setTimeout(resolve, 300));
    onSnapSettled.mockClear();
    fireEvent.pointerDown(button, { button: 0, pointerId: 2, clientX: 100, clientY: 600 });
    fireEvent.pointerUp(button, { pointerId: 2, clientX: 100, clientY: 600 });
    fireEvent.click(button);
    expect(onSnapSettled).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test("Beruehren des Blattes meldet onSheetTouch (Suchkarte schliessen)", () => {
    const onSheetTouch = vi.fn();
    render(
      <DragSheet snap="peek" onSheetTouch={onSheetTouch}>
        <p>Inhalt</p>
      </DragSheet>,
    );
    fireEvent.pointerDown(screen.getByText("Inhalt"));
    expect(onSheetTouch).toHaveBeenCalledTimes(1);
  });

  test("Tipp auf die Lasche schaltet weiterhin zwischen peek und full", () => {
    const onSnapSettled = vi.fn();
    render(
      <DragSheet snap="peek" onSnapSettled={onSnapSettled}>
        <p>Inhalt</p>
      </DragSheet>,
    );
    const sheet = sheetWithHeight(300);
    const handle = screen.getByTestId("drag-handle");
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 100, clientY: 510 });
    fireEvent.pointerUp(sheet, { pointerId: 1, clientX: 100, clientY: 510 });
    expect(onSnapSettled).toHaveBeenCalledWith("full");
  });
});
