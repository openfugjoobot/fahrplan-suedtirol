import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { TripRail } from "../TripRail";
import type { Departure } from "@/domain/departure";

const halte = (...namen: string[]) =>
  namen.map((name) => ({ name, time: "15:30", delayMin: null }));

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
  prevStops: halte("Bozen, Verdiplatz", "Bozen, Waltherplatz"),
  nextStops: halte("Bozen, Südtiroler Straße"),
};

describe("TripRail", () => {
  it("zeigt den Fahrzeugverlauf: davor, Standort, danach", () => {
    render(<TripRail departure={departure} onClose={vi.fn()} />);
    expect(screen.getAllByTestId("trip-stop-passed")).toHaveLength(2);
    expect(screen.getAllByTestId("trip-stop-current")).toHaveLength(1);
    expect(screen.getAllByTestId("trip-stop-next")).toHaveLength(1);
  });

  it("haengt das Endziel als letzten Punkt an und stellt es als Ziel dar", () => {
    render(<TripRail departure={departure} onClose={vi.fn()} />);
    const ziel = screen.getByTestId("trip-stop-destination");
    expect(ziel).toHaveTextContent("Branzoll");
    // Zielknoten = gefuellter Punkt (gleiche Sprache wie Details und Karte).
    const knoten = ziel.querySelector("span.rounded-full[style]");
    expect(knoten?.className).toContain("bg-[var(--brand)]");
    expect(knoten?.className).toContain("border-0");
  });

  it("verdoppelt das Ziel nicht, wenn EFA es schon als letzten Halt liefert", () => {
    render(
      <TripRail
        departure={{ ...departure, nextStops: halte("Bozen, Südtiroler Straße", "Branzoll") }}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("trip-stop-destination")).toBeNull();
  });

  it("schliesst ueber das X (kein Zurueck-Knopf mehr)", async () => {
    const onClose = vi.fn();
    render(<TripRail departure={departure} onClose={onClose} />);
    expect(screen.queryByText(/Zurück/)).toBeNull();
    const { default: userEvent } = await import("@testing-library/user-event");
    await userEvent.click(screen.getByRole("button", { name: /Fahrtverlauf schließen/ }));
    expect(onClose).toHaveBeenCalled();
  });

  it("schreibt keinen Hinweis an den Standort", () => {
    render(<TripRail departure={departure} onClose={vi.fn()} />);
    expect(screen.queryByText(/hier fährt er gerade ab/)).toBeNull();
  });
});
