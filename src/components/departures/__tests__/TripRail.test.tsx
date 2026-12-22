import { describe, it, expect, vi } from "vitest";
import { render as rtlRender, screen, within } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import { TripRail } from "../TripRail";
import type { Departure } from "@/domain/departure";

const halte = (...namen: string[]) =>
  namen.map((name) => ({ name, time: "15:30", delayMin: null }));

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
  prevStops: halte("Bozen, Verdiplatz", "Bozen, Waltherplatz"),
  nextStops: halte("Bozen, Südtiroler Straße"),
};

describe("TripRail", () => {
  it("zeigt den Fahrzeugverlauf: davor, Standort, danach", () => {
    render(<TripRail departure={departure} onClose={vi.fn()} />);
    expect(screen.getAllByTestId("trip-stop-passed")).toHaveLength(2);
    expect(screen.getAllByTestId("trip-stop-current")).toHaveLength(1);
    expect(screen.getAllByTestId("trip-stop-next")).toHaveLength(1);
  });

  it("schreibt lange Countdowns in Stunden wie bei Verbindungen", () => {
    /*
      Zeitpunkt MIT Zeitzone: `new Date(2026, 0, 15, 8, 0)` ist Ortszeit des
      Rechners. CI läuft in UTC, die App rechnet aber in Europe/Rome
      (`lib/zone.ts`) — dann war „jetzt" 09:00 und der Test erwartete 6:21
      statt 7:21 (CI rot am 22.12.).
    */
    vi.useFakeTimers({ now: new Date("2026-01-15T08:00:00+01:00") });
    try {
      render(<TripRail departure={departure} onClose={vi.fn()} />);
      /* 08:00 bis 15:21 = 441 min -> "7:21 h" statt "in 441 min". */
      expect(screen.getByText("in 7:21 h")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("haengt das Endziel als letzten Punkt an und stellt es als Ziel dar", () => {
    render(<TripRail departure={departure} onClose={vi.fn()} />);
    const ziel = screen.getByTestId("trip-stop-destination");
    expect(ziel).toHaveTextContent("Branzoll");
    // Zielknoten = gefuellter Punkt (gleiche Sprache wie Details und Karte).
    const knoten = ziel.querySelector("span.rounded-full[style]");
    expect(knoten?.className).toContain("border-0");
    expect(knoten?.getAttribute("style")).toContain("background-color: var(--brand)");
  });

  it("verdoppelt das Ziel nicht, wenn EFA es schon als letzten Halt liefert", () => {
    render(
      <TripRail
        departure={{ ...departure, nextStops: halte("Bozen, Südtiroler Straße", "Branzoll") }}
        onClose={vi.fn()}
      />,
    );
    // Genau EIN Zielknoten — kein zweiter Eintrag am Ende.
    expect(screen.getAllByTestId("trip-stop-destination")).toHaveLength(1);
    expect(within(screen.getByTestId("trip-stop-destination")).getByText("Branzoll")).toBeInTheDocument();
  });

  it("erkennt das Ziel auch bei abweichender Schreibweise (Komma)", () => {
    // EFA: Halt „Bozen, Rittner Seilbahn", Ziel „Bozen Rittner Seilbahn".
    render(
      <TripRail
        departure={{ ...departure, destination: "Bozen Rittner Seilbahn", nextStops: halte("Bozen, Rittner Seilbahn") }}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getAllByTestId("trip-stop-destination")).toHaveLength(1);
    // Der gelieferte Halt steht dort — nicht das Ziel ein zweites Mal.
    expect(within(screen.getByTestId("trip-stop-destination")).getByText("Bozen, Rittner Seilbahn")).toBeInTheDocument();
  });

  it("zeichnet den letzten Halt als Ziel, wenn der Verlauf dort endet", () => {
    render(
      <TripRail
        departure={{
          ...departure,
          destination: "Bozen Rittner Seilbahn",
          nextStops: [
            { name: "Bozen, Waltherplatz", time: "15:44", delayMin: 0 },
            { name: "Bozen, Rittner Seilbahn", time: "15:48", delayMin: 0 },
          ],
        }}
        onClose={vi.fn()}
      />,
    );
    // Nur EIN Zielknoten, und zwar der letzte Halt — mit seiner Zeit.
    expect(screen.getAllByTestId("trip-stop-destination")).toHaveLength(1);
    expect(screen.getAllByTestId("trip-stop-next")).toHaveLength(1);
    const ziel = screen.getByTestId("trip-stop-destination");
    expect(ziel).toHaveTextContent("Bozen, Rittner Seilbahn");
    expect(ziel).toHaveTextContent("15:48");
  });

  it("nutzt den kompletten Verlauf und findet den eigenen Halt per ID", () => {
    const run = {
      destination: "Kaltern",
      lineName: "Bus 131",
      path: "11.36,46.50 11.24,46.41",
      stops: [
        { id: "66000696", name: "Bozen, Funivia del Renon", time: "15:57", delayMin: 0 },
        { id: "66000651", name: "Bozen, Bahnhof Bozen", time: "15:59", delayMin: 1 },
        { id: "66000762", name: "Kaltern, Rottenburger Platz", time: "16:29", delayMin: 1 },
      ],
    };
    render(
      <TripRail
        // Der Ausschnitt der Abfahrtsliste ist absichtlich leer: die Ansicht
        // soll den kompletten Verlauf nehmen.
        departure={{ ...departure, stopId: "66000651", stopName: "Bozen, Bahnhof Bozen", prevStops: [], nextStops: [] }}
        run={run}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getAllByTestId("trip-stop-passed")).toHaveLength(1);
    expect(screen.queryAllByTestId("trip-stop-next")).toHaveLength(0);
    expect(screen.getAllByTestId("trip-stop-destination")).toHaveLength(1);
    expect(screen.getByTestId("trip-stop-current")).toHaveTextContent("Bozen, Bahnhof Bozen");
    const ziel = screen.getByTestId("trip-stop-destination");
    expect(ziel).toHaveTextContent("Kaltern, Rottenburger Platz");
    // Zeit und Verspaetung kommen aus dem Verlauf, nicht aus der Abfahrt.
    expect(ziel).toHaveTextContent("16:29");
  });

  it("zentriert die Perlen auf die jeweilige Textzeile", () => {
    render(<TripRail departure={departure} onClose={vi.fn()} />);
    const passed = screen.getAllByTestId("trip-stop-passed")[0];
    const passedDot = passed.querySelector(".fp-node-in") as HTMLElement;
    expect(passedDot.style.marginTop).toBe("0.5rem");
    const current = screen.getByTestId("trip-stop-current");
    const currentDot = current.querySelector(".fp-node-in") as HTMLElement;
    expect(currentDot.style.marginTop).toBe("0.25rem");
  });

  it("nutzt dieselben Ketten-Klassen wie Details und Fahrtbegleiter", () => {
    render(<TripRail departure={departure} onClose={vi.fn()} />);
    const klein = "min-w-0 break-words py-1 text-sm text-[var(--ink-muted)]";
    const gross = "break-words text-base font-semibold text-[var(--ink)]";

    for (const zeile of [
      ...screen.getAllByTestId("trip-stop-passed"),
      screen.getByTestId("trip-stop-next"),
    ]) {
      expect(zeile.querySelector("p")?.className).toBe(klein);
    }
    for (const zeile of [
      screen.getByTestId("trip-stop-current"),
      screen.getByTestId("trip-stop-destination"),
    ]) {
      expect(zeile.querySelector("p")?.className).toBe(gross);
    }
  });

  it("schliesst ueber das X (kein Zurueck-Knopf mehr)", async () => {
    const onClose = vi.fn();
    render(<TripRail departure={departure} onClose={onClose} />);
    expect(screen.queryByText(/Zurück/)).toBeNull();
    const { default: userEvent } = await import("@testing-library/user-event");
    await userEvent.click(screen.getByRole("button", { name: /Fahrtverlauf schließen/ }));
    expect(onClose).toHaveBeenCalled();
  });

  it("zeigt Verspätungen vergangener Halte grau, nicht in der Verspätungsfarbe", () => {
    render(
      <TripRail
        departure={{
          ...departure,
          prevStops: [{ name: "Bozen, Verdiplatz", time: "15:19", delayMin: 3 }],
          nextStops: [{ name: "Bozen, Südtiroler Straße", time: "15:26", delayMin: 2 }],
        }}
        onClose={vi.fn()}
      />,
    );
    const inSpan = (el: HTMLElement, test: (s: Element) => boolean) =>
      [...el.querySelectorAll("span")].filter(test);
    // Vergangen: grau (ink-muted), keine Verspaetungsfarbe. Sichtbar steht
    // nur "+3" (aria-hidden), daneben der ausgeschriebene Text für Screenreader.
    const grau = inSpan(
      screen.getByTestId("trip-stop-passed"),
      (s) => (s.className || "").includes("var(--ink-muted)") && (s.textContent ?? "").startsWith("+3"),
    );
    expect(grau).toHaveLength(1);
    expect(screen.getByTestId("trip-stop-passed").textContent).toContain("Verspätung 3 Minuten");
    expect(
      inSpan(screen.getByTestId("trip-stop-passed"), (s) => (s.getAttribute("style") || "").includes("--delay")),
    ).toHaveLength(0);
    // Kommend: bleibt farbig.
    expect(
      inSpan(screen.getByTestId("trip-stop-next"), (s) => (s.getAttribute("style") || "").includes("--delay")),
    ).toHaveLength(1);
  });

  it("schreibt keinen Hinweis an den Standort", () => {
    render(<TripRail departure={departure} onClose={vi.fn()} />);
    expect(screen.queryByText(/hier fährt er gerade ab/)).toBeNull();
  });
});
