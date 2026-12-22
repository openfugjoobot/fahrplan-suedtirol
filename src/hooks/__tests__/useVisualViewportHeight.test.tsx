import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { useVisualViewportHeight } from "../useVisualViewportHeight";

function Probe() {
  const height = useVisualViewportHeight();
  return <p data-testid="hoehe">{height ?? "keine"}</p>;
}

/** Minimaler Nachbau von `window.visualViewport` — nur, was der Hook liest. */
function mockViewport(hoehe: number) {
  const listener = new Set<() => void>();
  const viewport = {
    height: hoehe,
    addEventListener: (_event: string, handler: () => void) => listener.add(handler),
    removeEventListener: (_event: string, handler: () => void) => listener.delete(handler),
  };
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: viewport,
  });
  return {
    setzeHoehe: (next: number) => {
      viewport.height = next;
      for (const handler of listener) handler();
    },
    listener,
  };
}

describe("useVisualViewportHeight", () => {
  afterEach(() => {
    // jsdom kennt `visualViewport` nicht — den Mock wieder entfernen.
    delete (window as unknown as { visualViewport?: unknown }).visualViewport;
  });

  test("ohne API bleibt der Wert leer (CSS-Rueckfall greift)", () => {
    render(<Probe />);
    expect(screen.getByTestId("hoehe")).toHaveTextContent("keine");
  });

  test("liest die Hoehe und folgt der Tastatur", () => {
    /*
      Die Tastatur oeffnet: `visualViewport` schrumpft. Die Liste muss
      mitgehen, sonst liegen die unteren Treffer dahinter (iOS Safari).
    */
    const viewport = mockViewport(640);
    const { unmount } = render(<Probe />);
    expect(screen.getByTestId("hoehe")).toHaveTextContent("640");

    act(() => viewport.setzeHoehe(360));
    expect(screen.getByTestId("hoehe")).toHaveTextContent("360");

    // Aufraeumen: keine Hoerer bleiben am Viewport.
    unmount();
    expect(viewport.listener.size).toBe(0);
  });
});
