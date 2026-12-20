import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { withI18n } from "@/i18n/testing";
import { PAD_TOP } from "@/components/map/fitPadding";
import { CompanionCompass, type CompanionCompassProps } from "../CompanionCompass";

/** Bozen, Waltherplatz — Bezugspunkt fuer die Peilung. */
const POSITION = { lat: 46.4983, lon: 11.3548 };
/** Rund 111 m noerdlich der Position (gleicher Laengengrad). */
const TARGET_NORTH = "11.3548,46.4993";
/** Rund 77 m oestlich der Position (gleicher Breitengrad). */
const TARGET_EAST = "11.3558,46.4983";

function props(overrides: Partial<CompanionCompassProps> = {}): CompanionCompassProps {
  return {
    heading: 0,
    mapBearing: 0,
    position: POSITION,
    targetCoords: TARGET_NORTH,
    targetName: "Bozen, Bahnhof",
    onClose: () => {},
    ...overrides,
  };
}

describe("CompanionCompass", () => {
  it("dreht die Rose mit dem Geraetekurs und den Pfeil zur Zielpeilung", () => {
    render(withI18n(<CompanionCompass {...props({ heading: 0 })} />));

    // Ziel liegt direkt im Norden, Blick nach Norden: Pfeil nach oben.
    expect(screen.getByTestId("companion-compass-arrow")).toHaveStyle({
      transform: "rotate(0deg)",
    });
    expect(screen.getByTestId("companion-compass-rose")).toHaveStyle({
      transform: "rotate(0deg)",
    });
    // Himmelsrichtungen auf Deutsch: Osten ist O.
    const rose = within(screen.getByTestId("companion-compass-rose"));
    for (const letter of ["N", "O", "S", "W"]) {
      expect(rose.getByText(letter)).toBeInTheDocument();
    }
    expect(screen.getByText("Bahnhof")).toBeInTheDocument();
    expect(screen.getByTestId("companion-compass-hint")).toHaveTextContent("111 m");
    // Nur die Entfernung, ohne "Noch".
    expect(screen.getByTestId("companion-compass-hint").textContent).toBe("111 m");
    // Entfernung UND Ziel stehen im Ring (unter dem Mittelpunkt).
    const ring = screen.getByTestId("companion-compass-ring");
    expect(within(ring).getByTestId("companion-compass-hint")).toBeInTheDocument();
    // Kurzer Haltestellenname, der Ort klein darunter (wie im Abfahrtskopf).
    expect(within(ring).getByTestId("companion-compass-target")).toHaveTextContent(
      "Bahnhof",
    );
    expect(within(ring).getByTestId("companion-compass-place")).toHaveTextContent(
      "Bozen",
    );
    // Mit Geraetekurs keine Ersatz-Kennzeichnung.
    expect(screen.queryByTestId("companion-compass-source")).toBeNull();
  });

  it("zeigt Pfeil und Rose relativ zur Blickrichtung", () => {
    render(withI18n(<CompanionCompass {...props({ heading: 90 })} />));

    // Blick nach Osten, Ziel im Norden: Pfeil zeigt nach links (270°).
    expect(screen.getByTestId("companion-compass-arrow")).toHaveStyle({
      transform: "rotate(270deg)",
    });
    expect(screen.getByTestId("companion-compass-rose")).toHaveStyle({
      transform: "rotate(270deg)",
    });
  });

  it("beschriftet den Ring in der Katalogsprache (Westen ist im Italienischen O)", () => {
    render(
      withI18n(
        <CompanionCompass
          {...props({ targetCoords: "11.3538,46.4983", heading: 0 })}
        />,
        "it",
      ),
    );

    // Ringbeschriftung: Westen ist "O", nicht "W".
    const rose = within(screen.getByTestId("companion-compass-rose"));
    expect(rose.getByText("O")).toBeInTheDocument();
    expect(rose.queryByText("W")).toBeNull();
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

  it("zeigt ohne Ortung keinen Pfeil", () => {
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

  it("rechnet den Pfeil relativ zur Blickrichtung", () => {
    // Blick nach Nord und Ziel im Osten: Pfeil zeigt nach rechts (90°).
    render(withI18n(<CompanionCompass {...props({ heading: 0, targetCoords: TARGET_EAST })} />));
    expect(screen.getByTestId("companion-compass-arrow")).toHaveStyle({
      transform: "rotate(90deg)",
    });
  });

  it("zentriert sich ueber dem sichtbaren Kartenfeld", () => {
    render(
      withI18n(
        <CompanionCompass
          {...props({ leftInset: 444, topInset: 100, bottomInset: 200 })}
        />,
      ),
    );
    const stage = screen.getByTestId("companion-compass-stage");
    // Dieselben Raender wie der Karten-Fokus: oben zusaetzlich PAD_TOP.
    expect(stage).toHaveStyle({
      paddingLeft: "444px",
      paddingTop: `${100 + PAD_TOP}px`,
      paddingBottom: "200px",
    });
    // Groesse relativ zur sichtbaren Flaeche (cqmin) mit vmin-Rueckfall.
    const area = screen.getByTestId("companion-compass-ringarea");
    expect(area.getAttribute("style")).toContain("container-type");
    expect(screen.getByTestId("companion-compass-ring").getAttribute("style")).toContain("cqmin");
  });

  it("zeichnet keinen eigenen Mittelpunkt", () => {
    /*
      Der Ring selbst hat keinen Punkt in der Mitte (Wunsch 21.12.). Den
      Standort zeigt der Kartenmarker; der Pfeil beginnt mit Abstand zum
      Zentrum und deckt ihn nicht zu.
    */
    render(withI18n(<CompanionCompass {...props()} />));
    expect(screen.queryByTestId("companion-compass-me")).toBeNull();

    const arrow = screen.getByTestId("companion-compass-arrow");
    const shaft = arrow.querySelector("path")?.getAttribute("d") ?? "";
    // Der Schaft beginnt nicht im Zentrum (50): "M50 41V22".
    expect(shaft).toMatch(/^M50 4[0-9]/);
  });

  it("schliesst ueber den Knopf", async () => {
    const onClose = vi.fn();
    render(withI18n(<CompanionCompass {...props({ onClose })} />));

    await userEvent.click(screen.getByRole("button", { name: "Kompass schließen" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
