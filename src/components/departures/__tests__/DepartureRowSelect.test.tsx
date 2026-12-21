import { describe, it, expect, vi } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import userEvent from "@testing-library/user-event";
import { DepartureRow, NearbyDepartures } from "../NearbyDepartures";
import type { Departure } from "@/domain/departure";
import { localNow } from "@/lib/zone";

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

describe("DepartureRow", () => {
  it("bleibt eine normale Zeile ohne Sheet-Marker", () => {
    const { container } = render(<DepartureRow departure={departure} index={0} onSelect={vi.fn()} />);
    // Knöpfe sind vom Ziehen des Sheets ausgenommen (siehe DragSheet).
    expect(container.querySelector("[data-sheet-row]")).toBeNull();
    expect(container.querySelector('[data-animate-row="departure"]')).not.toBeNull();
  });

  it("meldet den Tipp an den Aufrufer", async () => {
    const onSelect = vi.fn();
    render(<DepartureRow departure={departure} index={0} onSelect={onSelect} />);
    await userEvent.click(screen.getByText("Branzoll"));
    expect(onSelect).toHaveBeenCalledWith(departure);
  });

  it("schreibt den Ausfall nicht in Grossbuchstaben", () => {
    /*
      „FÄLLT AUS" schrie in der Liste; Farbe und Flaeche reichen als
      Hervorhebung. Der Chip bleibt fett, aber in normaler Schreibung
      (Wunsch 17.12.).
    */
    render(
      <DepartureRow
        departure={{ ...departure, cancelled: true }}
        index={0}
        onSelect={vi.fn()}
      />,
    );
    const chip = screen.getByText("fällt aus");
    expect(chip.className).not.toContain("uppercase");
    expect(chip.className).toContain("font-bold");
  });

  it("liest den Countdown nicht vor, sondern die feste Abfahrtszeit", () => {
    /*
      Der Countdown ändert sich im Minutentakt. Stand er im Namen des
      Zeilenknopfs, sagten Screenreader die Zeile bei jeder Änderung erneut an
      („5 min", „4 min", …). Vorgelesen wird die Abfahrtszeit.
    */
    const [h, m] = localNow().time.split(":").map(Number);
    const total = (h * 60 + m + 5) % (24 * 60);
    const zeit = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    render(
      <DepartureRow
        departure={{
          ...departure,
          planned: zeit,
          realtime: zeit,
          punctuality: { kind: "known", delayMin: 0 },
        }}
        index={0}
        onSelect={vi.fn()}
      />,
    );
    // Sichtbar steht weiter der Countdown …
    expect(screen.getByText(/^\d+ min$/)).toBeInTheDocument();
    // … vorgelesen wird aber nur die Uhrzeit.
    const zeile = screen.getByRole("button");
    expect(zeile).toHaveAccessibleName(new RegExp(`um ${zeit}`));
    expect(zeile).not.toHaveAccessibleName(/\b\d+ min\b/);
  });

  it("nennt eine Minute Verspätung in der Einzahl", () => {
    render(
      <DepartureRow
        departure={{ ...departure, punctuality: { kind: "known", delayMin: 1 } }}
        index={0}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByRole("button")).toHaveAccessibleName(/1 Minute Verspätung/);
  });
});

describe("NearbyDepartures Aktualisierungszeile", () => {
  it("sagt den Sekundenzähler nicht im Sekundentakt an", () => {
    render(<NearbyDepartures departures={[departure]} updatedAt={Date.now()} autoReload />);
    // Sichtbar zählt die Sekunden …
    const sichtbar = screen.getByText(/^(gerade aktualisiert|vor \d+ s aktualisiert)$/);
    expect(sichtbar).toHaveAttribute("aria-hidden", "true");
    // … vorgelesen wird nur der Zustand.
    expect(screen.getByText("Liste wird automatisch aktualisiert")).toBeInTheDocument();
  });

  it("sagt „pausiert“ ohne Sekundenzähler an", () => {
    render(<NearbyDepartures departures={[departure]} updatedAt={Date.now()} autoReload={false} />);
    expect(screen.getByText(/pausiert · /)).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Automatische Aktualisierung ist pausiert")).toBeInTheDocument();
  });
});
