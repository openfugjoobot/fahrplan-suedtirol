import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";
import { ListLoading } from "../ListLoading";

describe("ListLoading", () => {
  /*
    Der Ladetext und die Sekunden waren das letzte Element im Skeleton und
    rutschten bei einem kurzen Blatt (mobil `peek`) aus dem Bild. Jetzt klebt
    die Statuszeile unten am Blatt, deshalb wird hier ihre Verankerung geprueft —
    nicht nur, dass die Knoten im DOM liegen.
  */
  it("haelt Ladetext und Sekunden unten am Blatt fest", () => {
    render(withI18n(<ListLoading label="Verbindungen werden gesucht" />));

    const status = screen.getByText("prüft Verbindung …");
    expect(status).toBeInTheDocument();
    expect(screen.getByText("0s")).toBeInTheDocument();

    const bar = status.closest("div");
    expect(bar).toHaveClass("sticky", "bottom-0");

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
