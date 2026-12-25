import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { withI18n } from "@/i18n/testing";
import { ApiError } from "@/lib/apiClient";

/**
 * Zustand von `useMessages` je Test setzen. Der Hook hat den Netzaufruf; hier
 * interessiert nur, was die Liste daraus macht.
 */
const zustand = vi.hoisted(() => ({
  useMessages: vi.fn(),
}));

vi.mock("@/hooks/useMessages", () => ({ useMessages: zustand.useMessages }));

import { MessageList } from "../MessageList";

function fehler() {
  const refetch = vi.fn();
  zustand.useMessages.mockReturnValue({
    data: undefined,
    error: new ApiError("Der Fahrplan-Server ist nicht erreichbar.", 502, "efa_unavailable"),
    refetch,
  });
  return { refetch };
}

describe("MessageList – Fehlerzustand", () => {
  it("zeigt den Meldungsfehler als StatePanel, mit Retry und ohne Suchfeld", async () => {
    const { refetch } = fehler();
    render(withI18n(<MessageList onClose={vi.fn()} />));

    const panel = screen.getByRole("alert");
    expect(panel).toHaveTextContent("Meldungen gerade nicht erreichbar");
    expect(panel).toHaveTextContent("Der Fahrplan-Server hat nicht geantwortet.");
    // Leere Liste wäre gelogen — der Fehler ersetzt sie.
    expect(screen.queryByText("Keine Meldungen in dieser Auswahl.")).toBeNull();
    // Das Suchfeld gehört zur Liste, nicht zum Fehler.
    expect(screen.queryByRole("searchbox")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect(refetch).toHaveBeenCalled();

    await userEvent.click(screen.getByText("Technische Details"));
    expect(screen.getByText("efa_unavailable · HTTP 502")).toBeInTheDocument();
  });

  it("das Blatt lässt sich auch im Fehlerfall über X schließen", async () => {
    fehler();
    const onClose = vi.fn();
    render(withI18n(<MessageList onClose={onClose} />));

    await userEvent.click(screen.getByRole("button", { name: "Meldungen schließen" }));
    expect(onClose).toHaveBeenCalled();
  });
});
