import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DepartureRow } from "../NearbyDepartures";
import type { Departure } from "@/domain/departure";

const departure: Departure = {
  line: "110",
  product: "Bus",
  destination: "Branzoll",
  planned: "15:21",
  realtime: "15:21",
  punctuality: { kind: "known", delayMin: 0 },
  platform: "C",
  countdownMin: 0,
  stopName: "Bozen, Bahnhof Bozen",
};

describe("DepartureRow — erst aufklappen, dann antippen", () => {
  it("fuehrt in den Verlauf, wenn die Liste offen ist", async () => {
    const onSelect = vi.fn();
    render(<DepartureRow departure={departure} index={0} onSelect={onSelect} selectEnabled />);
    await userEvent.click(screen.getByText("Branzoll"));
    expect(onSelect).toHaveBeenCalledWith(departure);
  });

  it("oeffnet nichts, solange die Liste nur als Streifen steht (peek)", async () => {
    const onSelect = vi.fn();
    const { container } = render(
      <DepartureRow departure={departure} index={0} onSelect={onSelect} selectEnabled={false} />,
    );
    await userEvent.click(screen.getByText("Branzoll"));
    expect(onSelect).not.toHaveBeenCalled();
    // Ohne eigene Aktion bleibt die Zeile fuer das Sheet „Inhalt": der Tipp
    // darf dort das Aufziehen ausloesen (data-sheet-row fehlt).
    expect(container.querySelector("[data-sheet-row]")).toBeNull();
  });
});
