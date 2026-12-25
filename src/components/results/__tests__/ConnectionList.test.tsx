import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { withI18n } from "@/i18n/testing";
import { ApiError } from "@/lib/apiClient";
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

describe("ConnectionList – Fehlerzustand", () => {
  it("zeigt den Suchfehler als StatePanel mit Retry und Details", async () => {
    const retry = vi.fn();
    const error = new ApiError("Der Fahrplan-Server ist nicht erreichbar.", 502, "efa_unavailable");
    render(
      withI18n(
        list({
          origin: "Bozen, Busbahnhof",
          destination: "Graun im Vinschgau",
          error,
          onRetry: retry,
        }),
      ),
    );

    /*
      `role="alert"` ist die Störung (nicht `status`): der Fehler unterbricht
      das, was gerade lief. Der Klartext nennt die Ursache, der Retry steht
      darunter, der Befund erst im Disclosure.
    */
    const panel = screen.getByRole("alert");
    expect(panel).toHaveTextContent("Fahrplan gerade nicht erreichbar");
    expect(panel).toHaveTextContent("Der Fahrplan-Server hat nicht geantwortet.");
    // Nicht der Leerzustand: ein Fehler ist keine leere Liste.
    expect(screen.queryByText("Keine Verbindung gefunden")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect(retry).toHaveBeenCalled();

    await userEvent.click(screen.getByText("Technische Details"));
    expect(screen.getByText("efa_unavailable · HTTP 502")).toBeInTheDocument();
  });

  it("zeigt statt einer leeren Abfahrtsliste den Abfahrtsfehler", () => {
    render(
      withI18n(
        list({
          origin: "Bozen, Busbahnhof",
          departures: [],
          departuresSingleStop: true,
          error: new Error("kaputt"),
        }),
      ),
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Abfahrten nicht abrufbar");
    expect(screen.queryByText("Keine Abfahrten in der nächsten Zeit.")).toBeNull();
  });
});
