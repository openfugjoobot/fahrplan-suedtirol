import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { withI18n } from "@/i18n/testing";
import { CompanionCompass, type CompanionCompassProps } from "../CompanionCompass";

/** Bozen, Waltherplatz — Bezugspunkt fuer die Peilung. */
const POSITION = { lat: 46.4983, lon: 11.3548 };
/** Rund 111 m noerdlich der Position (gleicher Laengengrad). */
const TARGET = "11.3548,46.4993";

function props(overrides: Partial<CompanionCompassProps> = {}): CompanionCompassProps {
  return {
    heading: 0,
    mapBearing: 0,
    position: POSITION,
    targetCoords: TARGET,
    targetName: "Bozen, Bahnhof",
    onClose: () => {},
    ...overrides,
  };
}

describe("CompanionCompass", () => {
  it("dreht die Rose mit dem Geraetekurs und den Pfeil zur Zielpeilung", () => {
    render(withI18n(<CompanionCompass {...props({ heading: 0 })} />));

    expect(screen.getByTestId("companion-compass-source")).toHaveTextContent("Kompass");
    // Ziel liegt direkt im Norden, Blick nach Norden: Pfeil nach oben.
    expect(screen.getByTestId("companion-compass-arrow")).toHaveStyle({
      transform: "rotate(0deg)",
    });
    expect(screen.getByTestId("companion-compass-rose")).toHaveStyle({
      transform: "rotate(0deg)",
    });
    // Himmelsrichtungen auf Deutsch: Osten ist O.
    for (const letter of ["N", "O", "S", "W"]) {
      expect(screen.getByText(letter)).toBeInTheDocument();
    }
    expect(screen.getByText("Bozen, Bahnhof")).toBeInTheDocument();
    expect(screen.getByTestId("companion-compass-hint")).toHaveTextContent("111 m");
  });

  it("zeigt Pfeil und Rose relativ zur Blickrichtung", () => {
    render(withI18n(<CompanionCompass {...props({ heading: 90 })} />));

    // Blick nach Osten, Ziel im Norden: Pfeil zeigt nach links (270°).
    expect(screen.getByTestId("companion-compass-arrow")).toHaveStyle({
      transform: "rotate(270deg)",
    });
    expect(screen.getByTestId("companion-compass-rose")).toHaveStyle({
      transform: "rotate(-90deg)",
    });
  });

  it("faellt ohne Sensor auf die Kartenausrichtung zurueck", () => {
    render(
      withI18n(<CompanionCompass {...props({ heading: null, mapBearing: 30 })} />),
    );

    expect(screen.getByTestId("companion-compass-source")).toHaveTextContent(
      "Karte als Kompass",
    );
    // Kurs 30: Ziel im Norden liegt dann bei -30 -> 330.
    expect(screen.getByTestId("companion-compass-arrow")).toHaveStyle({
      transform: "rotate(330deg)",
    });
  });

  it("nennt die fehlende Erlaubnis als Grund", () => {
    render(
      withI18n(<CompanionCompass {...props({ heading: null, denied: true })} />),
    );
    expect(screen.getByTestId("companion-compass-source")).toHaveTextContent(
      "Ohne Kompass-Erlaubnis",
    );
  });

  it("zeigt ohne Ortung keinen Pfeil, aber die Rose", () => {
    render(withI18n(<CompanionCompass {...props({ position: null })} />));

    expect(screen.queryByTestId("companion-compass-arrow")).toBeNull();
    expect(screen.getByTestId("companion-compass-hint")).toHaveTextContent(
      "Ortung nötig für Richtung",
    );
  });

  it("sagt, wenn kein Ziel gesetzt ist", () => {
    render(withI18n(<CompanionCompass {...props({ targetCoords: null })} />));

    expect(screen.queryByTestId("companion-compass-arrow")).toBeNull();
    expect(screen.getByTestId("companion-compass-hint")).toHaveTextContent(
      "Kein Ziel in Sicht",
    );
  });

  it("schliesst ueber den Knopf", async () => {
    const onClose = vi.fn();
    render(withI18n(<CompanionCompass {...props({ onClose })} />));

    await userEvent.click(screen.getByRole("button", { name: "Kompass schließen" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("zentriert sich ueber dem sichtbaren Kartenfeld", () => {
    render(withI18n(<CompanionCompass {...props({ leftInset: 444 })} />));
    expect(screen.getByTestId("companion-compass")).toHaveStyle({
      left: "calc(50% + 222px)",
    });
  });
});
