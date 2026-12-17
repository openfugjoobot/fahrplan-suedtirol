import { describe, it, expect, vi } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import userEvent from "@testing-library/user-event";
import { DepartureRow } from "../NearbyDepartures";
import { tapOnlyRaisedSheet, TAP_RAISE_GRACE_MS } from "@/hooks/useSearchView";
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
  it("laesst das Sheet den Tipp zuerst aufziehen (kein data-sheet-row)", () => {
    const { container } = render(<DepartureRow departure={departure} index={0} onSelect={vi.fn()} />);
    /*
      Ohne `data-sheet-row` zaehlt der Tipp fuer DragSheet als Inhalt und zieht
      das Sheet auf. Nur so kommt man aus „peek" heraus; die Zeilenaktion
      entscheidet danach die Suchlogik.
    */
    expect(container.querySelector("[data-sheet-row]")).toBeNull();
    expect(container.querySelector('[data-animate-row="departure"]')).not.toBeNull();
  });

  it("meldet den Tipp an den Aufrufer (Oeffnen entscheidet die Suchlogik)", async () => {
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
});

describe("tapOnlyRaisedSheet", () => {
  it("gilt fuer den Tipp, der gerade aufgezogen hat", () => {
    expect(tapOnlyRaisedSheet(1000, 1000)).toBe(true);
    expect(tapOnlyRaisedSheet(1000, 1000 + TAP_RAISE_GRACE_MS - 1)).toBe(true);
  });

  it("gilt nicht ohne Aufziehen und nicht nach dem Fenster", () => {
    expect(tapOnlyRaisedSheet(0, 5000)).toBe(false);
    expect(tapOnlyRaisedSheet(1000, 1000 + TAP_RAISE_GRACE_MS)).toBe(false);
  });
});
