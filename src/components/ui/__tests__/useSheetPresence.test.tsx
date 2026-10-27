import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { useSheetPresence, SheetStage } from "../useSheetPresence";

/**
 * Alle Sheets sollen gleich ein- und austreten. Vorher hatte nur Liste und
 * Detail die Animation; Filter, Fahrpreise und Meldungen erschienen hart.
 */

function Probe({ offen }: { offen: boolean }) {
  const { state, sichtbar } = useSheetPresence(offen);
  // Der Aufrufer nimmt das Blatt aus dem Baum, sobald die Animation vorbei ist.
  if (!sichtbar) return null;
  return <div data-testid="blatt" data-state={state} />;
}

describe("useSheetPresence", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("startet offen mit open", () => {
    render(<Probe offen />);
    expect(screen.getByTestId("blatt")).toHaveAttribute("data-state", "open");
  });

  it("bleibt nach dem Schliessen kurz fuer den Austritt", () => {
    const { rerender } = render(<Probe offen />);
    rerender(<Probe offen={false} />);
    // Direkt nach dem Schliessen: exit, noch im Baum.
    expect(screen.getByTestId("blatt")).toHaveAttribute("data-state", "exit");


    // Nach der Animation ist es weg.
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("blatt")).toBeNull();
  });

  it("zeigt nichts, wenn nie offen", () => {
    render(
      <SheetStage offen={false}>{(p) => <div data-testid="x">{p.sichtbar ? "da" : "weg"}</div>}</SheetStage>,
    );
    expect(screen.queryByTestId("x")).toBeNull();
  });

  it("reicht open durch SheetStage", () => {
    render(
      <SheetStage offen>{(p) => <div data-testid="x" data-state={p.state} />}</SheetStage>,
    );
    expect(screen.getByTestId("x")).toHaveAttribute("data-state", "open");
  });
});
