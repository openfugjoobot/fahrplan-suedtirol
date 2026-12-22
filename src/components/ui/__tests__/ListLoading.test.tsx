import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";
import { ListLoading } from "../ListLoading";

describe("ListLoading", () => {
  /*
    Ladetext und Sekunden standen zuletzt als Klebestreifen am unteren Blattrand.
    Sie sitzen jetzt oben — auf der Zeile, die bei den Abfahrten nach dem Laden
    „vor X s aktualisiert" traegt (`Freshness` in `NearbyDepartures`); bei den
    Verbindungen gibt es diesen Zaehler nicht, die Zeile steht trotzdem dort
    (Wunsch 22.12.). Innerhalb der Zeile: Text links, Sekunden rechts. Geprueft
    wird genau diese Verankerung, nicht nur, dass die Knoten im DOM liegen.
  */
  it("setzt Ladetext und Sekunden auf die Zeile des Aktualisiert-Zaehlers", () => {
    render(withI18n(<ListLoading label="Verbindungen werden gesucht" />));

    const status = screen.getByText("prüft Verbindung …");
    expect(status).toBeInTheDocument();
    expect(screen.getByText("0s")).toBeInTheDocument();

    const strip = status.closest("div");
    // In der Zeile: Text links, Sekunden rechts.
    expect(strip).toHaveClass("justify-between", "px-4", "py-1.5");
    // Kein Kleben mehr am unteren Rand.
    expect(strip).not.toHaveClass("sticky", "bottom-0", "mt-auto");
    // Die Statuszeile steht VOR den Skeleton-Zeilen, nicht darunter.
    const skeleton = strip?.parentElement;
    expect(skeleton?.firstElementChild).toBe(strip);

    // Klartext fuer Screenreader liegt am Statusbereich, nicht an der Zeile.
    expect(screen.getByRole("status")).toHaveAttribute(
      "aria-label",
      "Verbindungen werden gesucht",
    );
  });

  it("nennt im Abfahrtsmodus die passenden Schritte", () => {
    render(withI18n(<ListLoading label="Abfahrten werden geladen" variant="departure" />));

    expect(screen.getByText("lädt Abfahrten …")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveAttribute(
      "aria-label",
      "Abfahrten werden geladen",
    );
  });
});
