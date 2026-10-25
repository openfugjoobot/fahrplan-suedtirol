import { render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die Tests pruefen die deutsche Fassung. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { StatePanel } from "../StatePanel";

describe("StatePanel", () => {
  test("Fehlerzustand zeigt Klartext, Retry und aufklappbare Details", async () => {
    const retry = vi.fn();
    render(
      <StatePanel
        kind="error"
        title="Fahrplan gerade nicht erreichbar"
        description="Bitte noch einmal versuchen."
        details="EFA 504"
        action={{ label: "Erneut versuchen", onClick: retry }}
      />,
    );

    expect(screen.getByText("Fahrplan gerade nicht erreichbar")).toBeInTheDocument();

    await userEvent.click(screen.getByText("Technische Details"));
    expect(screen.getByText("EFA 504")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect(retry).toHaveBeenCalled();
  });

  test("Leerzustand nennt einen nächsten Schritt", () => {
    render(
      <StatePanel
        kind="empty"
        title="Keine Verbindung gefunden"
        description="Versuche eine spätere Abfahrt oder ein weiteres Verkehrsmittel."
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Keine Verbindung gefunden");
  });
});
