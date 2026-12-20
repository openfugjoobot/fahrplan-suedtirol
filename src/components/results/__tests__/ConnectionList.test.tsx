import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";
import { ConnectionList } from "../ConnectionList";

function list(overrides: Partial<Parameters<typeof ConnectionList>[0]> = {}) {
  return (
    <ConnectionList
      origin={null}
      destination={null}
      connections={[]}
      selectedIndex={null}
      onSelect={vi.fn()}
      onClose={vi.fn()}
      onRefresh={vi.fn()}
      onPage={vi.fn()}
      paging={false}
      {...overrides}
    />
  );
}

describe("ConnectionList – Abfahrtskopf", () => {
  it("zeigt den kurzen Haltestellennamen, darunter Ort und Label", () => {
    render(
      withI18n(
        list({
          origin: "Seis (Kastelruth), Busbahnhof",
          departures: [],
          departuresSingleStop: true,
          departuresLabel: "Abfahrten",
        }),
      ),
    );

    expect(screen.getByText("Busbahnhof")).toBeInTheDocument();
    expect(screen.getByText("Seis (Kastelruth) · Abfahrten")).toBeInTheDocument();
    expect(screen.queryByText("Seis (Kastelruth), Busbahnhof")).toBeNull();
  });

  it("nimmt das Modus-Label (Ankünfte) mit in die zweite Zeile", () => {
    render(
      withI18n(
        list({
          origin: "Bozen, Bahnhof",
          departures: [],
          departuresSingleStop: true,
          departuresLabel: "Ankünfte",
        }),
      ),
    );

    expect(screen.getByText("Bahnhof")).toBeInTheDocument();
    expect(screen.getByText("Bozen · Ankünfte")).toBeInTheDocument();
  });

  it("laesst Namen ohne Ortskomma unveraendert", () => {
    render(
      withI18n(
        list({
          origin: "Rittner Seilbahn",
          departures: [],
          departuresSingleStop: true,
          departuresLabel: "Abfahrten",
        }),
      ),
    );

    expect(screen.getByText("Rittner Seilbahn")).toBeInTheDocument();
    expect(screen.getByText("Abfahrten")).toBeInTheDocument();
  });

  it("zeigt bei mehreren Haltestellen weiter den Umkreis-Titel", () => {
    render(
      withI18n(
        list({
          origin: "In der Nähe",
          departures: [],
          departuresSingleStop: false,
          departuresLabel: "Abfahrten",
        }),
      ),
    );

    expect(screen.getByText("Abfahrten in der Nähe")).toBeInTheDocument();
  });

  it("laesst den Namen im Verbindungsmodus unveraendert", () => {
    render(
      withI18n(
        list({ origin: "Seis (Kastelruth), Busbahnhof", destination: "Bozen, Bahnhof" }),
      ),
    );

    expect(screen.getByText("Seis (Kastelruth), Busbahnhof")).toBeInTheDocument();
  });
});
