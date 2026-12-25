import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RingShowcase } from "../RingShowcase";
import { withI18n } from "@/i18n/testing";
import type { ConnectionsResult } from "@/domain/connection";

/*
  Die Karte ist WebGL; im Test zählt nur, dass die aktuelle Verbindung
  ankommt. Der Mock zeigt die Linie als Datenattribut.
*/
vi.mock("../MapPreview", () => ({
  MapPreview: ({
    connection,
  }: {
    connection?: { legs?: Array<{ line?: string }> } | null;
  }) => <div data-testid="map-preview" data-line={connection?.legs?.[0]?.line ?? ""} />,
}));

/** Namen der fünf Demo-Halte in der Antwort — EFA liefert sie sprachrichtig. */
const STRASSE =
  "streetID:1::22021008:-1:Drususallee:Bozen:Drususallee::Drususallee: 39100:ANY:DIVA_STREET:678149:348505:APBV:apb:0";

const NAMEN: Record<string, string> = {
  "66002084": "Bozen, Waltherplatz",
  [STRASSE]: "Bozen, Drususallee",
  "66000221": "Meran, Therme",
  "66000998": "Brixen, Bahnhof Brixen",
  "66002083": "Bozen, Rittner Seilbahn",
};

const VERBINDUNG: ConnectionsResult = {
  origin: "Bozen, Waltherplatz",
  destination: "Meran, Therme",
  warnings: [],
  session: null,
  connections: [
    {
      depart: "14:30",
      arrive: "15:02",
      duration: "00:32",
      interchange: 0,
      legs: [
        {
          line: "10A",
          product: "Bus",
          destination: "Meran, Therme",
          durationMin: 32,
          path: "11.354139,46.497877 11.30,46.52 11.159114,46.668546",
          departure: {
            name: "Bozen, Waltherplatz",
            platform: "B",
            planned: "14:30",
            realtime: "14:30",
            punctuality: { kind: "known", delayMin: 0 },
            coords: "11.35,46.49",
            cancelled: false,
          },
          arrival: {
            name: "Meran, Therme",
            platform: null,
            planned: "15:02",
            realtime: "15:02",
            punctuality: { kind: "known", delayMin: 0 },
            coords: "11.16,46.67",
            cancelled: false,
          },
          intermediateStops: [],
        },
      ],
    },
  ],
};

/** Antwort des Haltestellen-Abrufs: nur der Name zählt hier. */
function haltAntwort(url: string) {
  const id = new URL(url, "http://x").searchParams.get("stop") ?? "";
  return { stop: NAMEN[id] ?? null, departures: [] };
}

const seite = (locale: "de" | "it" | "en" = "de", appHref = "/de/fahrplan") =>
  render(withI18n(<RingShowcase locale={locale} appHref={appHref} />, locale));

const knoten = () =>
  screen.getAllByRole("button", {
    name: /Waltherplatz|Drususallee|Therme|Bahnhof Brixen|Rittner Seilbahn/,
  });

describe("RingShowcase", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.includes("/api/connections")) {
          return new Response(JSON.stringify(VERBINDUNG), { status: 200 });
        }
        return new Response(JSON.stringify(haltAntwort(url)), { status: 200 });
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("zeigt die Bühne der App mit fünf Halten und der Lupe als Link", async () => {
    const { container } = seite();
    /* Dieselben Kreise wie in der Auskunft (`RingNode`). */
    expect(container.querySelector(".ring-stage")).toBeInTheDocument();
    expect(container.querySelectorAll("[data-ring-id]").length).toBeGreaterThanOrEqual(5);
    await waitFor(() => expect(knoten()).toHaveLength(5));
    // Die Mitte ist der eigene Standort, die Lupe führt in die Auskunft.
    expect(screen.getByText("Dein Standort")).toBeInTheDocument();
    const suche = screen.getByRole("link", { name: "Ort suchen" });
    expect(suche).toHaveAttribute("href", "/de/fahrplan");
    expect(screen.getByText("Suchen")).toBeInTheDocument();
  });

  test("beschreibt Karte und Schnellwahl getrennt", () => {
    const { container } = seite();
    const stichworte = [...container.querySelectorAll(".fp-instrument__note dt")].map(
      (el) => el.textContent,
    );
    expect(stichworte).toEqual(["Karte", "Schnellwahl"]);
    const texte = [...container.querySelectorAll(".fp-instrument__note dd")].map(
      (el) => el.textContent,
    );
    expect(texte[0]).toMatch(/Alle Haltestellen/);
    expect(texte[1]).toMatch(/Zwei Halte ziehen/);
  });

  test("gibt jedem Favoriten sein richtiges Symbol", async () => {
    const { container } = seite();
    await waitFor(() => expect(knoten()).toHaveLength(5));
    const symbol = (id: string) => {
      const node = [...container.querySelectorAll("[data-ring-id]")].find(
        (el) => el.getAttribute("data-ring-id") === id,
      );
      return node?.querySelector("button svg")?.innerHTML;
    };
    // Waltherplatz: Bus. Drususallee: Straße (Straßensymbol).
    expect(symbol("66002084")).toContain("M8 6v6");
    expect(symbol(STRASSE)).toContain("M12 17v4");
    // Therme: Bus. Brixen Bahnhof: Zug. Rittner Seilbahn: Seilbahn.
    expect(symbol("66000221")).toContain("M8 6v6");
    expect(symbol("66000998")).toContain("M8 3.1V7");
    expect(symbol("66002083")).toContain("M10 3h.01");
  });

  test("holt die Ortsnamen der Halte in der Sprache des Abschnitts", async () => {
    const namenIt: Record<string, string> = {
      "66002084": "Bolzano, Piazza Walther",
      [STRASSE]: "Bolzano, Drususallee",
      "66000221": "Merano, Terme",
      "66000998": "Bressanone, Stazione di Bressanone",
      "66002083": "Bolzano, Funivia del Renon",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const id = new URL(url, "http://x").searchParams.get("stop") ?? "";
        return new Response(JSON.stringify({ stop: namenIt[id] ?? null, departures: [] }), {
          status: 200,
        });
      }),
    );
    seite("it", "/it/orari");
    // Die Namen kommen aus EFA (hier gemockt), nicht aus einer deutschen Konstante.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Merano, Terme/ })).toBeInTheDocument(),
    );
    expect(screen.getByRole("link", { name: "Cerca località" })).toHaveAttribute("href", "/it/orari");
  });

  test("zwei Halte antippen fragt dieselbe Verbindungs-API wie die App", async () => {
    seite();
    await waitFor(() => expect(knoten()).toHaveLength(5));
    fireEvent.click(knoten()[0]!);
    fireEvent.click(knoten()[2]!);

    await waitFor(() =>
      expect(screen.getByTestId("map-preview")).toHaveAttribute("data-line", "10A"),
    );

    const aufrufe = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((call) =>
      String(call[0]),
    );
    const verbindung = aufrufe.find(
      (url) => url.includes("/api/connections") && url.includes("to=66000221"),
    );
    expect(verbindung).toBeDefined();
    expect(verbindung).toContain("from=66002084");
    expect(verbindung).toContain("to=66000221");
    expect(verbindung).toContain("locale=de");
    expect(verbindung).toMatch(/date=\d{8}/);
    expect(verbindung).toMatch(/time=\d{4}/);
  });

  test("der Link unter der Verbindung öffnet dieselbe Suche in der Auskunft", async () => {
    seite();
    await waitFor(() => expect(knoten()).toHaveLength(5));
    fireEvent.click(knoten()[0]!);
    fireEvent.click(knoten()[2]!);

    const link = await screen.findByRole("link", { name: /In der Auskunft öffnen/ });
    await waitFor(() =>
      expect(screen.getByTestId("map-preview")).toHaveAttribute("data-line", "10A"),
    );
    const href = link.getAttribute("href") ?? "";
    expect(href).toContain("/de/fahrplan");
    expect(href).toContain("from=66002084");
    expect(href).toContain("to=66000221");
    expect(href).toContain("fromCoord=");
    expect(href).toContain("toCoord=");
  });

  test("setzt die Auswahl zurück", async () => {
    seite();
    await waitFor(() => expect(knoten()).toHaveLength(5));
    fireEvent.click(knoten()[0]!);
    fireEvent.click(knoten()[2]!);
    await waitFor(() =>
      expect(screen.getByTestId("map-preview")).toHaveAttribute("data-line", "10A"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Auswahl zurücksetzen" }));
    expect(screen.getByTestId("map-preview")).not.toHaveAttribute("data-line", "10A");
    expect(screen.getByText(/Halt auf Halt ziehen/)).toBeInTheDocument();
  });

  test("sagt es, wenn die Verbindung nicht geladen werden kann", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.includes("/api/connections")) throw new Error("offline");
        return new Response(JSON.stringify(haltAntwort(url)), { status: 200 });
      }),
    );
    seite();
    await waitFor(() => expect(knoten()).toHaveLength(5));
    fireEvent.click(knoten()[0]!);
    fireEvent.click(knoten()[2]!);

    await waitFor(() =>
      expect(screen.getByText("Die Verbindung konnte nicht geladen werden.")).toBeInTheDocument(),
    );
  });

  test("ohne Geste startet keine Verbindungssuche", async () => {
    seite();
    await waitFor(() => expect(knoten()).toHaveLength(5));
    /*
      Die Kartenvorschau holt ihre Beispielverbindung ebenfalls über
      `/api/connections`. Entscheidend ist, dass die Ring-Paarung
      (Bozen → Meran) ohne Geste nie angefragt wird.
    */
    const aufrufe = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((call) =>
      String(call[0]),
    );
    expect(aufrufe.some((url) => url.includes("to=66000221"))).toBe(false);
  });
});
