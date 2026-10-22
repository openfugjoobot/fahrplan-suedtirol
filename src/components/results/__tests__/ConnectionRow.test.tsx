import { render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

/**
 * Mobil (max-width: 720px) antwortet matchMedia anders — so lässt sich der
 * eine vs. zwei Klickziele-Fall ohne Browser prüfen.
 */
function setViewport(mobile: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: mobile,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}
import type { Connection } from "@/domain/connection";
import { ConnectionRow } from "../ConnectionRow";

function connection(overrides: Partial<Connection> = {}): Connection {
  return {
    depart: "19:20",
    arrive: "20:02",
    duration: "00:42",
    interchange: 1,
    legs: [
      {
        line: "201",
        product: "Regionalbus",
        destination: "Meran",
        durationMin: 22,
        departure: { name: "Bozen", platform: "A", planned: "19:20", realtime: "19:27", punctuality: { kind: "known", delayMin: 7 }, cancelled: false },
        arrival: { name: "Meran", platform: null, planned: "20:02", realtime: "20:09", punctuality: { kind: "known", delayMin: 7 }, cancelled: false },
        intermediate: [],
        mot: "5",
      },
    ],
    ...overrides,
  };
}

describe("ConnectionRow", () => {
  test("Verspätung erscheint als +N in Bernstein, Planzeit klein daneben", () => {
    render(<ConnectionRow connection={connection()} index={0} selected={false} onSelect={() => {}} onOpen={() => {}} />);

    // Abfahrt UND Ankunft sind verspätet -> zwei "+7" (groß: Echtzeit, klein: Planzeit).
    const deltas = screen.getAllByText("+7");
    expect(deltas).toHaveLength(2);
    expect(deltas[0]).toHaveStyle({ color: "var(--delay)" });
    const planned = document.querySelector("[data-planned]");
    expect(planned).toHaveTextContent("19:20");
    expect(planned?.className).toContain("text-[var(--ink-muted)]");
  });

  test("ohne Echtzeitdaten bleibt die Verspätung leer", () => {
    const withoutRealtime = connection({
      legs: [
        {
          ...connection().legs[0],
          departure: { name: "Bozen", platform: null, planned: "19:20", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
          arrival: { name: "Meran", platform: null, planned: "20:02", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
        },
      ],
    });

    render(<ConnectionRow connection={withoutRealtime} index={0} selected={false} onSelect={() => {}} onOpen={() => {}} />);

    expect(screen.queryByText(/Planzeit/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^\+\d/)).not.toBeInTheDocument();
  });

  test("die Zeile meldet die Auswahl, öffnet aber keine Details", async () => {
    const onSelect = vi.fn();
    const onOpen = vi.fn();
    render(
      <ConnectionRow connection={connection()} index={2} selected={false} onSelect={onSelect} onOpen={onOpen} />,
    );

    await screen.getByTestId("connection-row").click();
    expect(onSelect).toHaveBeenCalledWith(2);
    expect(onOpen).not.toHaveBeenCalled();
  });

  test("der Griff rechts öffnet die Details, ohne die Karte umzustellen", async () => {
    const onSelect = vi.fn();
    const onOpen = vi.fn();
    render(
      <ConnectionRow connection={connection()} index={2} selected={false} onSelect={onSelect} onOpen={onOpen} />,
    );

    await screen.getByRole("button", { name: /Details zu 19:20–20:02 öffnen/ }).click();
    expect(onOpen).toHaveBeenCalledWith(2);
    expect(onSelect).not.toHaveBeenCalled();
  });

  test("mobil führt der Zeilentipp direkt in die Details", async () => {
    setViewport(true);
    const onSelect = vi.fn();
    const onOpen = vi.fn();
    render(
      <ConnectionRow connection={connection()} index={2} selected={false} onSelect={onSelect} onOpen={onOpen} />,
    );

    await screen.getByTestId("connection-row").click();
    expect(onOpen).toHaveBeenCalledWith(2);
    expect(onSelect).not.toHaveBeenCalled();
  });

  test("mobil erscheint der Pfeil erst in der gewählten Zeile", () => {
    setViewport(true);
    const { rerender } = render(
      <ConnectionRow connection={connection()} index={0} selected={false} onSelect={() => {}} onOpen={() => {}} />,
    );
    expect(screen.queryByTestId("connection-share")).not.toBeInTheDocument();

    rerender(
      <ConnectionRow connection={connection()} index={0} selected onSelect={() => {}} onOpen={() => {}} />,
    );
    expect(screen.getByTestId("connection-share")).toBeInTheDocument();
  });

  test("desktop wählt die Zeile weiterhin nur aus", async () => {
    setViewport(false);
    const onSelect = vi.fn();
    const onOpen = vi.fn();
    render(
      <ConnectionRow connection={connection()} index={1} selected={false} onSelect={onSelect} onOpen={onOpen} />,
    );

    await screen.getByTestId("connection-row").click();
    expect(onSelect).toHaveBeenCalledWith(1);
    expect(onOpen).not.toHaveBeenCalled();
  });
});
