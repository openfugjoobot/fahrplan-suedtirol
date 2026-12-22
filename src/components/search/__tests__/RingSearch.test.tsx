import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render as rtlRender, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { withI18n } from "@/i18n/testing";
import { backStackZuruecksetzen } from "@/lib/backStack";
import type { Stop } from "@/domain/stop";
import { RingSearch } from "../RingSearch";

const render = (ui: React.ReactNode) =>
  rtlRender(
    withI18n(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        {ui}
      </QueryClientProvider>,
    ),
  );

const FAVORITES: Stop[] = [
  { id: "1", name: "Bahnhof Bozen", place: "Bozen" },
  { id: "2", name: "Therme Meran", place: "Meran" },
];

/** Der Ring zeigt das Einrasten (~520 ms), bevor er sucht. */
const animation = () => new Promise((resolve) => setTimeout(resolve, 750));

const base = { onShowMask: () => {}, onSearch: () => {}, compact: false, onExpand: () => {} };

/** Suchtreffer der Schnellwahl: Halt, Adresse und Straße. */
const PLACES: Stop[] = [
  { id: "66000468", name: "Bahnhof Bozen", place: "Bozen", kind: "stop" },
  { id: "streetID:28:1", name: "Neumarkt, Hauptplatz 1", place: "Neumarkt", kind: "address" },
  { id: "streetID:67::", name: "Hauptplatz", place: "Auer", kind: "street" },
];

describe("RingSearch", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem("fahrplan:favorites", JSON.stringify(FAVORITES));
    // Das Suchfeld ist eine eigene Zurueck-Ebene — Stapel je Test neu.
    backStackZuruecksetzen();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.includes("/api/stops")) {
          return new Response(JSON.stringify({ stops: PLACES }), { status: 200 });
        }
        return new Response(JSON.stringify({ stop: null, departures: [] }), { status: 200 });
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  test("Favorit mit langem Namen: kurzer Name oben, Ort klein darunter", () => {
    /*
      Favoriten liegen mit Orts-Praefix im Speicher („Bozen, Busbahnhof").
      Auf dem Ring steht wie in der Vorschlagsliste nur der Name, der Ort
      darunter (Wunsch 16.12.) — sonst stuende „Bozen" zweimal da.
    */
    window.localStorage.setItem(
      "fahrplan:favorites",
      JSON.stringify([{ id: "9", name: "Bozen, Busbahnhof", place: "Bozen" }]),
    );
    render(<RingSearch {...base} here={null} />);

    expect(screen.getByRole("button", { name: "Bozen, Busbahnhof" })).toBeInTheDocument();
    expect(screen.getByText("Busbahnhof")).toBeInTheDocument();
    expect(screen.getByText("Bozen")).toBeInTheDocument();
    expect(screen.queryByText("Bozen, Busbahnhof")).not.toBeInTheDocument();
  });

  test("Bahnhof: Ort im aufgeklappten Ring, nicht in der zugeklappten Zeile", () => {
    window.localStorage.setItem(
      "fahrplan:favorites",
      JSON.stringify([{ id: "11", name: "Bahnhof Bozen", place: "Bozen", modes: "0" }]),
    );

    const { unmount } = render(<RingSearch {...base} here={null} />);
    expect(screen.getByText("Bozen")).toBeInTheDocument();
    unmount();

    // Zugeklappt bleibt nur der Name — kein Platz fuer den Ort.
    render(<RingSearch {...base} here={null} compact />);
    expect(screen.queryByText("Bozen")).toBeNull();
  });

  test("zwei Halte antippen startet die Suche", async () => {
    const onSearch = vi.fn();
    render(<RingSearch {...base} here={null} onSearch={onSearch} />);

    await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    await userEvent.click(screen.getByRole("button", { name: /Therme Meran/ }));
    expect(screen.getByTestId("ring-search")).toHaveAttribute("data-locked", "1");
    await animation();

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][0].id).toBe("1");
    expect(onSearch.mock.calls[0][1].id).toBe("2");
  });

  test("Ziehen und loslassen startet die Suche sofort ohne Zwischen-Einrasten", () => {
    /*
      Beim Ziehen auf einen Kreis wird das Band direkt beim Loslassen
      angerissen. Vorher schob sich ein ~520 ms langes Einrast-Federn
      dazwischen und ruckte kurz vor der Schwingung (gemeldet 19.12.).
    */
    const onSearch = vi.fn();
    const { container } = render(<RingSearch {...base} here={null} onSearch={onSearch} />);
    const stage = container.querySelector(".ring-stage") as HTMLElement;
    const ziel = container.querySelector('[data-ring-id="2"]') as HTMLElement;
    const original = document.elementFromPoint;
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => ziel,
    });
    try {
      fireEvent.pointerDown(screen.getByRole("button", { name: /Bahnhof Bozen/ }), {
        button: 0,
        pointerId: 1,
        clientX: 10,
        clientY: 10,
      });
      fireEvent.pointerMove(stage, { pointerId: 1, clientX: 200, clientY: 200 });
      fireEvent.pointerUp(stage, { pointerId: 1, clientX: 200, clientY: 200 });

      expect(onSearch).toHaveBeenCalledTimes(1);
      expect(onSearch.mock.calls[0][0].id).toBe("1");
      expect(onSearch.mock.calls[0][1].id).toBe("2");
    } finally {
      if (original) {
        Object.defineProperty(document, "elementFromPoint", {
          configurable: true,
          value: original,
        });
      } else {
        delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
      }
    }
  });

  test("Tippen reisst das Band an wie das Ziehen", async () => {
    /*
      Vorher hing der Reiss-Effekt am Loslassen: eine per Tipp gewaehlte
      Verbindung erschien als starres, gerades Band (Wunsch 21.12.: bitte
      genauso schwingen lassen wie beim Ziehen).

      Die Harness spiegelt die App: das Ergebnis der Schnellwahl kommt als
      `fromId`/`toId` zurueck, die Komponente bleibt dieselbe. Ein `rerender`
      mit fremdem Baum waere ein Neumount — die Refs (und damit der Reiss-
      Zustand) waeren weg.
    */
    function Harness() {
      const [paar, setPaar] = useState<{ from: string; to: string } | null>(null);
      return (
        <RingSearch
          {...base}
          here={null}
          fromId={paar?.from ?? null}
          toId={paar?.to ?? null}
          onSearch={(from, to) => setPaar({ from: from.id, to: to.id })}
        />
      );
    }

    const w = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");
    const h = Object.getOwnPropertyDescriptor(Element.prototype, "clientHeight");
    /*
      jsdom misst nichts: Buehne von Hand setzen, sonst steigt der Band-Effekt
      bei `width <= 0` aus. Auf `Element.prototype`, weil die Buehne beim
      Re-Render neu erzeugt wird — ein Stub am Knoten waere dann weg.
    */
    Object.defineProperty(Element.prototype, "clientWidth", { configurable: true, get: () => 400 });
    Object.defineProperty(Element.prototype, "clientHeight", { configurable: true, get: () => 300 });
    try {
      const { container } = render(<Harness />);
      await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
      await userEvent.click(screen.getByRole("button", { name: /Therme Meran/ }));
      await animation();

      /*
        Der Effekt malt imperativ; ein Re-Render setzt `d` kurz auf den
        statischen Pfad zurueck. Deshalb ein paar Frames lang nachsehen —
        gerissen heisst: irgendwann steht ein Bogen (Q) da, starr waere
        immer nur "M … L …".
      */
      const bandPath = () => container.querySelector("[data-chain]")?.getAttribute("d") ?? "";
      let gebogen = bandPath().includes("Q");
      for (let i = 0; i < 20 && !gebogen; i += 1) {
        await act(async () => {
          await new Promise((done) => setTimeout(done, 20));
        });
        gebogen = bandPath().includes("Q");
      }
      expect(bandPath()).toContain("Q");
    } finally {
      if (w) Object.defineProperty(Element.prototype, "clientWidth", w);
      if (h) Object.defineProperty(Element.prototype, "clientHeight", h);
    }
  });

  test("Ziehen auf das Plus faerbt es blau wie die Halte", () => {
    /*
      Gemeldet 21.12.: Beim Zielen auf das Plus hob sich dieses nur hell
      (`brand-soft`) ab, waehrend die Halte gefuellt blau wurden. Jetzt traegt
      das Plus im Ziel-Zustand dasselbe `NODE_GOAL` wie ein Halt.
    */
    const { container } = render(<RingSearch {...base} here={null} />);
    const stage = container.querySelector(".ring-stage") as HTMLElement;
    const plus = screen.getByRole("button", { name: "Neuer Favorit" });
    const original = document.elementFromPoint;
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => plus,
    });
    try {
      fireEvent.pointerDown(screen.getByRole("button", { name: /Bahnhof Bozen/ }), {
        button: 0,
        pointerId: 1,
        clientX: 10,
        clientY: 10,
      });
      fireEvent.pointerMove(stage, { pointerId: 1, clientX: 300, clientY: 300 });

      // Gefuelltes Blau wie ein Ziel-Halt, nicht nur der helle Offen-Zustand.
      expect(plus.className).toContain("bg-[var(--brand)]");
      expect(plus.className).toContain("text-[var(--on-line)]");
      /*
        Und die Ruhe-Klassen duerfen NICHT mehr danebenstehen: `cn` loest keine
        Tailwind-Konflikte auf, sonst gewann `bg-[var(--surface)]` per
        CSS-Reihenfolge und das Plus blieb weiss (gemeldet 21.12.).
      */
      expect(plus.className).not.toContain("bg-[var(--surface)]");
      expect(plus.className).not.toContain("text-[var(--ink-muted)]");
    } finally {
      if (original) {
        Object.defineProperty(document, "elementFromPoint", {
          configurable: true,
          value: original,
        });
      } else {
        delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
      }
    }
  });

  test("Mein Standort nach Halt: der eigene Standort ist der Start", async () => {
    const onSearch = vi.fn();
    const here: Stop = {
      id: "here",
      name: "Dein Standort",
      place: "",
      coords: "11.35,46.49",
      kind: "location",
    };
    render(<RingSearch {...base} here={here} onSearch={onSearch} />);

    await userEvent.click(screen.getByRole("button", { name: "Mein Standort" }));
    await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    await animation();

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][0].id).toBe("here");
    expect(onSearch.mock.calls[0][1].id).toBe("1");
  });

  test("zugeklappt: die Zeile bleibt sichtbar und klappt den Ring auf", async () => {
    const onExpand = vi.fn();
    render(<RingSearch {...base} here={null} compact onExpand={onExpand} />);

    // Die Kreise bleiben stehen, nur eben in einer Zeile.
    expect(screen.getByTestId("ring-search")).toHaveAttribute("data-compact", "1");
    expect(screen.getByRole("button", { name: /Bahnhof Bozen/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Schnellwahl öffnen" }));
    expect(onExpand).toHaveBeenCalled();
  });

  test("zugeklappt: Start und Ziel bleiben eingekreist und haengen an einem Band", () => {
    const { container } = render(
      <RingSearch {...base} here={null} compact fromId="1" toId="2" />,
    );

    const kette = container.querySelector("[data-chain]");
    expect(kette).toBeInTheDocument();
    /*
      Das Band ist gespannt und gerade: es verbindet die beiden Kreismitten
      ohne Durchhang (Wunsch 19.12.).
    */
    const d = kette?.getAttribute("d") ?? "";
    const [, ax, ay, bx, by] = d.match(
      /M ([\d.]+) ([\d.]+) L ([\d.]+) ([\d.]+)/,
    ) as RegExpMatchArray;
    expect(Number(ax)).toBeLessThan(Number(bx));
    expect(Number(ay)).toBeCloseTo(Number(by), 5);

    // Der Faden startet und endet in der Mitte der Kugeln (Wunsch 17.12.).
    const mitte = (id: string) => {
      const knoten = container.querySelector(`[data-ring-id="${id}"]`) as HTMLElement;
      return { x: parseFloat(knoten.style.left), y: parseFloat(knoten.style.top) };
    };
    expect(Number(ax)).toBeCloseTo(mitte("1").x, 5);
    expect(Number(ay)).toBeCloseTo(mitte("1").y, 5);
    expect(Number(bx)).toBeCloseTo(mitte("2").x, 5);
    expect(Number(by)).toBeCloseTo(mitte("2").y, 5);

    // Beide Halte sind markiert.
    for (const name of [/Bahnhof Bozen/, /Therme Meran/]) {
      expect(screen.getByRole("button", { name }).className).toContain("ring-2");
    }
  });

  test("Faden liegt hinter den Kugeln, beim Zielen davor", () => {
    /*
      Ruhende Kette: hinter allem (z-10), damit sie nicht quer ueber fremde
      Namen laeuft (Wunsch 18.12.). Beim Zielen davor (z-[25], gemeldet
      18.12.), unter den markierten Kreisen (z-[26]).
    */
    window.localStorage.setItem(
      "fahrplan:favorites",
      JSON.stringify([...FAVORITES, { id: "3", name: "Waltherplatz", place: "Bozen" }]),
    );
    const { container, unmount } = render(
      <RingSearch {...base} here={null} compact fromId="1" toId="2" />,
    );
    const svgKlasse = (root: HTMLElement) =>
      root.querySelector(".ring-stage > svg")?.getAttribute("class") ?? "";
    const knoten = (root: HTMLElement, id: string) =>
      root.querySelector(`[data-ring-id="${id}"]`)?.getAttribute("class") ?? "";
    expect(svgKlasse(container)).toContain("z-10");
    expect(knoten(container, "1")).toContain("z-[26]");
    expect(knoten(container, "2")).toContain("z-[26]");
    // Ein nicht markierter Kreis bleibt hinter dem Faden.
    expect(knoten(container, "3")).toContain("z-0");

    unmount();
    const zweite = render(<RingSearch {...base} here={null} />);
    expect(svgKlasse(zweite.container)).toContain("z-10");

    const kreis = screen.getByRole("button", { name: /Bahnhof Bozen/ });
    fireEvent.pointerDown(kreis, { button: 0, clientX: 10, clientY: 10 });
    expect(svgKlasse(zweite.container)).toContain("z-[25]");
    // Angefasst = umrandet: der Kreis bleibt ueber dem Faden.
    expect(knoten(zweite.container, "1")).toContain("z-[26]");
    expect(knoten(zweite.container, "2")).toContain("z-20");
  });

  test("Tippen startet die Suche ohne Zwischen-Einrasten", async () => {
    /*
      Frueher lief nach dem zweiten Tipp noch ~520 ms ein Faden von A nach B —
      als „gerade Linie vor der Schwingung" gemeldet (21.12.). Jetzt geht es
      direkt ans Band: die Suche laeuft sofort, der Faden liegt wieder hinter
      den Kugeln (kein Zielen mehr), Start und Ziel bleiben markiert.
    */
    const onSearch = vi.fn();
    const { container } = render(<RingSearch {...base} here={null} onSearch={onSearch} />);

    await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    await userEvent.click(screen.getByRole("button", { name: /Therme Meran/ }));

    // Ohne Warten: die Suche ist schon ausgeloest.
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("ring-search")).toHaveAttribute("data-locked", "1");

    const svgKlasse = container.querySelector(".ring-stage > svg")?.getAttribute("class") ?? "";
    const knoten = (id: string) =>
      container.querySelector(`[data-ring-id="${id}"]`)?.getAttribute("class") ?? "";
    expect(svgKlasse).toContain("z-10");
    expect(knoten("1")).toContain("z-[26]");
    expect(knoten("2")).toContain("z-[26]");
  });

  test("zugeklappt ohne Suche: keine Kette", () => {
    const { container } = render(<RingSearch {...base} here={null} compact />);
    expect(container.querySelector("[data-chain]")).not.toBeInTheDocument();
  });

  test("Doppelklick auf eine leere Stelle wechselt zur Suchmaske", () => {
    /*
      Wunsch 17.12.: Die beiden Suchkarten wechseln per Doppelklick auf eine
      leere Flaeche. Kreise sind ausgenommen — dort ist der Doppeltipp schon
      die Abfrage der Abfahrten.
    */
    const onSwitchMode = vi.fn();
    const { container } = render(<RingSearch {...base} here={null} onSwitchMode={onSwitchMode} />);

    fireEvent.doubleClick(container.querySelector("[data-search-card]")!);
    expect(onSwitchMode).toHaveBeenCalledTimes(1);

    fireEvent.doubleClick(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    expect(onSwitchMode).toHaveBeenCalledTimes(1);
  });

  test("Filter offen: der Ring meldet das dem Aufrufer", async () => {
    // Die Sheets darunter werden dann ausgeblendet (Wunsch 17.12.).
    const onTrayOpen = vi.fn();
    render(<RingSearch {...base} here={null} onTrayOpen={onTrayOpen} />);

    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(onTrayOpen).toHaveBeenLastCalledWith(true);
    const block = screen.getByText("Verbindungsart").closest("[class*='overflow-y-auto']");
    expect(block?.className).toContain("max-h-[25vh]");
    expect(block?.className).toContain("md:max-h-[240px]");
    expect(block?.className).toContain("overscroll-contain");

    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(onTrayOpen).toHaveBeenLastCalledWith(false);
  });

  test("beim Zielen liegt der Faden vor den normalen Kugeln", () => {
    /*
      Hinter den Kugeln war der Faden beim Ziehen kaum zu sehen (gemeldet
      18.12.). Beim Zielen also z-[25] (ueber z-20, unter den markierten
      Kreisen z-[26]); als ruhende Kette bleibt er hinter allem.
    */
    const { container } = render(<RingSearch {...base} here={null} fromId="1" toId="2" />);
    const faden = container.querySelector("path.ring-line")?.closest("svg");
    expect(faden).not.toBeNull();
    expect(faden).toHaveClass("z-10");

    fireEvent.pointerDown(screen.getByRole("button", { name: /Bahnhof Bozen/ }), {
      button: 0,
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    });
    expect(faden).toHaveClass("z-[25]");
    expect(faden).not.toHaveClass("z-10");
  });

  test("neue Wahl loescht die Marken der alten Suche", () => {
    /*
      Start und Ziel der letzten Suche blieben eingekreist und blau, waehrend
      man schon neu waehlte (gemeldet 18.12.).
    */
    render(<RingSearch {...base} here={null} fromId="1" toId="2" />);

    expect(screen.getByRole("button", { name: /Therme Meran/ }).closest("[data-ring-id]")).toHaveAttribute(
      "data-goal",
      "1",
    );

    // Auswahl starten: die alten Marken gelten nicht mehr.
    fireEvent.pointerDown(screen.getByRole("button", { name: /Bahnhof Bozen/ }), {
      button: 0,
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    });
    expect(
      screen.getByRole("button", { name: /Therme Meran/ }).closest("[data-ring-id]"),
    ).not.toHaveAttribute("data-goal");
  });

  test("Filter geaendert: neue Suche und das Feld klappt wieder zu", async () => {
    /*
      Vorher galt die Filterwahl erst bei der naechsten Verbindung — jetzt
      sucht sie sofort neu (gemeldet 18.12.). Danach zu: solange das Feld
      offen ist, sind die Blaetter ausgeblendet.
    */
    const onOptionsChange = vi.fn();
    const onTrayOpen = vi.fn();
    render(
      <RingSearch
        {...base}
        here={null}
        fromId="1"
        toId="2"
        onTrayOpen={onTrayOpen}
        onOptionsChange={onOptionsChange}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    await userEvent.click(screen.getByRole("button", { name: "wenig Umstiege" }));

    expect(onOptionsChange).toHaveBeenCalledTimes(1);
    expect(onOptionsChange.mock.calls[0][0].options.routeType).toBe("leastinterchange");
    expect(onTrayOpen).toHaveBeenLastCalledWith(true);

    // Nach der letzten Aenderung zu — die Suche soll sichtbar werden.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(onTrayOpen).toHaveBeenLastCalledWith(false);
  });

  test("Uhrzeit geaendert: neu suchen, auch wenn Start/Ziel nicht am Ring liegen", async () => {
    /*
      Aus der Maske oder von der Karte gewaehlte Halte stehen nicht auf dem
      Ring. Uhrzeit aendern muss trotzdem neu suchen (gemeldet 18.12.).
    */
    const onSearch = vi.fn();
    const onTrayOpen = vi.fn();
    const from: Stop = { id: "66000468", name: "Bahnhof Bozen", place: "Bozen" };
    const to: Stop = { id: "66000469", name: "Waltherplatz", place: "Bozen" };
    render(
      <RingSearch
        {...base}
        here={null}
        fromId={from.id}
        toId={to.id}
        fromStop={from}
        toStop={to}
        onSearch={onSearch}
        onTrayOpen={onTrayOpen}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /Abfahrtszeit wählen/ }));
    fireEvent.change(screen.getByLabelText("Abfahrtszeit"), { target: { value: "18:30" } });

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][2].time).toBe("18:30");

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(onTrayOpen).toHaveBeenLastCalledWith(false);
  });

  test("ohne Suche bleibt das aufgeklappte Feld offen", async () => {
    // Nichts zu suchen: ein zuschnappendes Feld waere beim Einstellen nur im Weg.
    const onTrayOpen = vi.fn();
    render(<RingSearch {...base} here={null} onTrayOpen={onTrayOpen} />);

    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    await userEvent.click(screen.getByRole("button", { name: "wenig Umstiege" }));

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(onTrayOpen).toHaveBeenLastCalledWith(true);
  });

  test("zurueckgesetzte Suche: kein Kreis bleibt eingerastet", async () => {
    /*
      X im Ergebnisblatt loescht Start und Ziel. Der zuletzt eingerastete
      Zielkreis darf dann nicht weiter eingekreist bleiben (gemeldet 17.12.).
    */
    const { container, rerender } = render(
      <RingSearch {...base} here={null} fromId="1" toId="2" />,
    );
    await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    await userEvent.click(screen.getByRole("button", { name: /Therme Meran/ }));
    await animation();

    rerender(<RingSearch {...base} here={null} fromId={null} toId={null} />);

    expect(container.querySelectorAll("button.ring-2")).toHaveLength(0);
  });

  test("angezeigte Suche: die uebrigen Kreise treten hinter den Faden zurueck", () => {
    /*
      Wie die Haltestellen auf der Karte, sobald eine Route gezeigt wird: nur
      Start und Ziel bleiben stehen, alles andere wird grau und liegt unter
      dem Faden (Wunsch 17.12.).
    */
    window.localStorage.setItem(
      "fahrplan:favorites",
      JSON.stringify([...FAVORITES, { id: "3", name: "Waltherplatz", place: "Bozen" }]),
    );
    const { container } = render(<RingSearch {...base} here={null} fromId="1" toId="2" />);

    const knoten = (id: string) => container.querySelector(`[data-ring-id="${id}"]`);
    expect(knoten("1")).not.toHaveAttribute("data-dim");
    expect(knoten("2")).not.toHaveAttribute("data-dim");
    expect(knoten("3")).toHaveAttribute("data-dim", "1");
    // Der Faden liegt ueber dem grauen Kreis (z-0), aber unter den umrandeten (z-[26]).
    expect(knoten("3")?.className).toContain("z-0");
    expect(knoten("1")?.className).toContain("z-[26]");
  });

  test("neue Suche starten hebt das Zuruecktreten wieder auf", async () => {
    window.localStorage.setItem(
      "fahrplan:favorites",
      JSON.stringify([...FAVORITES, { id: "3", name: "Waltherplatz", place: "Bozen" }]),
    );
    const { container } = render(<RingSearch {...base} here={null} fromId="1" toId="2" />);

    expect(container.querySelector('[data-ring-id="3"]')).toHaveAttribute("data-dim", "1");

    await userEvent.click(screen.getByRole("button", { name: /Waltherplatz/ }));

    // Auswahl laeuft: die Kette ist weg, damit auch das Ausgrauen.
    expect(screen.getByTestId("ring-search")).toHaveAttribute("data-picked", "3");
    expect(container.querySelector('[data-ring-id="3"]')).not.toHaveAttribute("data-dim");
  });

  test("zugeklappt: zwei Kreise in der Zeile starten die Suche", async () => {
    const onSearch = vi.fn();
    render(<RingSearch {...base} here={null} compact onSearch={onSearch} />);

    await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    await userEvent.click(screen.getByRole("button", { name: /Therme Meran/ }));
    await animation();

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][1].id).toBe("2");
  });

  test("weniger als fuenf Favoriten: Plus oeffnet ein Suchfeld", async () => {
    // Kein Verlauf mehr: die Haltestelle wird wie in der Maske gesucht.
    window.localStorage.setItem(
      "fahrplan:stops",
      JSON.stringify([{ id: "7", name: "Meran, Therme", place: "Meran" }]),
    );
    render(<RingSearch {...base} here={null} />);

    await userEvent.click(screen.getByRole("button", { name: "Neuer Favorit" }));

    const menu = screen.getByTestId("ring-picker-menu");
    expect(menu).toHaveAttribute("data-picker", "favorite");
    expect(within(menu).getByPlaceholderText("Haltestelle, Adresse, Straße")).toBeInTheDocument();
    /*
      Das Feld steht IM Kartenfluss (Vorgabe 22.12.): kein Overlay, kein
      seitenweiter Blur. Der Ring tritt dafuer zurueck — `inert` nimmt ihn aus
      Fokus und Screenreader, die Titelzeile sagt die Absicht.
    */
    expect(screen.queryByTestId("ring-picker-backdrop")).not.toBeInTheDocument();
    expect(menu.className).not.toContain("z-[45]");
    expect(screen.getByText("Neuer Favorit", { selector: "p" })).toBeInTheDocument();
    // Der Ring ist waehrend der Suche nicht bedienbar (aria-hidden + inert).
    expect(screen.queryByRole("button", { name: "Neuer Favorit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ort suchen" })).not.toBeInTheDocument();
    /*
      Das Feld steht IN der Karte (Wunsch 17.12.), nicht in einem eigenen
      schwebenden Panel. Der Info-Knopf weicht ihm, solange es offen ist.
    */
    expect(screen.getByTestId("ring-search")).toContainElement(menu);
    expect(
      screen.queryByRole("button", { name: "So funktioniert die Schnellwahl" }),
    ).not.toBeInTheDocument();
    // Der Verlauf taucht dort nicht mehr auf.
    expect(menu).not.toHaveTextContent("Therme");
    // Der Hinweis steht seit 17.12. im Info-Popover, nicht mehr in der Karte.
    expect(
      screen.queryByText("Zwei Punkte verbinden · Doppeltipp = Abfahrten"),
    ).not.toBeInTheDocument();
    expect(menu.className).not.toContain("border-t");
  });

  test("Escape schliesst das Suchfeld, aber nicht die Schnellwahl", async () => {
    /*
      Vorher schlug der Tastendruck vom Feld bis zum Dokument durch: Escape
      schloss die Liste UND wechselte zur Maske. Jetzt schliesst der erste
      Escape nur das Feld, der zweite verlaesst die Schnellwahl.
    */
    const onShowMask = vi.fn();
    render(<RingSearch {...base} here={null} onShowMask={onShowMask} />);

    await userEvent.click(screen.getByRole("button", { name: "Ort suchen" }));
    expect(screen.getByTestId("ring-picker-menu")).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByTestId("ring-picker-menu")).not.toBeInTheDocument();
    expect(onShowMask).not.toHaveBeenCalled();

    await userEvent.keyboard("{Escape}");
    expect(onShowMask).toHaveBeenCalledTimes(1);
  });

  test("Adresse und Straße lassen sich ueber das Plus als Favorit speichern", async () => {
    /*
      Wunsch 17.12.: Beide Masken sollen auch Adressen und Straßen als Favorit
      koennen — die Schnellwahl zeigte bisher nur Haltestellen.
    */
    render(<RingSearch {...base} here={null} />);

    const add = async (treffer: RegExp) => {
      await userEvent.click(screen.getByRole("button", { name: "Neuer Favorit" }));
      const menu = screen.getByTestId("ring-picker-menu");
      const feld = within(menu).getByPlaceholderText("Haltestelle, Adresse, Straße");
      await userEvent.type(feld, "Hauptplatz");
      await userEvent.click(await within(menu).findByRole("option", { name: treffer }));
    };

    await add(/Neumarkt/);
    expect(screen.getByRole("button", { name: /Neumarkt, Hauptplatz 1/ })).toBeInTheDocument();
    await add(/Auer/);
    expect(screen.getByRole("button", { name: /Auer, Hauptplatz/ })).toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem("fahrplan:favorites") ?? "[]") as Array<{
      id: string;
      kind?: string;
    }>;
    expect(saved).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "streetID:28:1", kind: "address" }),
        expect.objectContaining({ id: "streetID:67::", kind: "street" }),
      ]),
    );
  });

  test("Lupe legt die Auswahl nur temporär an (kein Favorit)", async () => {
    /*
      Wunsch 21.12.: Die Lupe sucht einen Ort und legt ihn vorübergehend als
      Kugel an. Gespeichert wird nichts — Favoriten entstehen über den Stern.
    */
    render(<RingSearch {...base} here={null} />);

    await userEvent.click(screen.getByRole("button", { name: "Ort suchen" }));
    const menu = screen.getByTestId("ring-picker-menu");
    expect(menu).toHaveAttribute("data-picker", "search");

    const feld = within(menu).getByPlaceholderText("Haltestelle, Adresse, Straße");
    await userEvent.type(feld, "Hauptplatz");
    await userEvent.click(await within(menu).findByRole("option", { name: /Neumarkt/ }));

    expect(screen.getByRole("button", { name: /Neumarkt, Hauptplatz 1/ })).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem("fahrplan:favorites") ?? "[]") as Array<{
      id: string;
    }>;
    expect(saved.map((eintrag) => eintrag.id)).toEqual(["1", "2"]);
  });

  test("Lupe mit getipptem Start sucht sofort zum gewaehlten Ort", async () => {
    const onSearch = vi.fn();
    render(<RingSearch {...base} here={null} onSearch={onSearch} />);

    // Start antippen, dann die Lupe — die Auswahl wird gleich das Ziel.
    await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    await userEvent.click(screen.getByRole("button", { name: "Ort suchen" }));

    const menu = screen.getByTestId("ring-picker-menu");
    const feld = within(menu).getByPlaceholderText("Haltestelle, Adresse, Straße");
    await userEvent.type(feld, "Hauptplatz");
    await userEvent.click(await within(menu).findByRole("option", { name: /Neumarkt/ }));

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][0].id).toBe("1");
    expect(onSearch.mock.calls[0][1].id).toBe("streetID:28:1");
    // Die temporäre Kugel steht danach als Ziel am Ring.
    expect(screen.getByRole("button", { name: /Neumarkt, Hauptplatz 1/ })).toBeInTheDocument();
  });

  test("temporäre Kugel ist als Ziel nutzbar", async () => {
    const onSearch = vi.fn();
    render(<RingSearch {...base} here={null} onSearch={onSearch} />);

    // Ohne Start: Auswahl legt nur die Kugel an.
    await userEvent.click(screen.getByRole("button", { name: "Ort suchen" }));
    const menu = screen.getByTestId("ring-picker-menu");
    await userEvent.type(
      within(menu).getByPlaceholderText("Haltestelle, Adresse, Straße"),
      "Hauptplatz",
    );
    await userEvent.click(await within(menu).findByRole("option", { name: /Neumarkt/ }));
    expect(onSearch).not.toHaveBeenCalled();

    // Danach ganz normal: Start antippen, Temp-Kugel als Ziel antippen.
    await userEvent.click(screen.getByRole("button", { name: /Bahnhof Bozen/ }));
    await userEvent.click(screen.getByRole("button", { name: /Neumarkt, Hauptplatz 1/ }));

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][0].id).toBe("1");
    expect(onSearch.mock.calls[0][1].id).toBe("streetID:28:1");
  });

  test("Ziehen auf die Lupe sucht nach der Auswahl von dort", async () => {
    const onSearch = vi.fn();
    const { container } = render(<RingSearch {...base} here={null} onSearch={onSearch} />);
    const stage = container.querySelector(".ring-stage") as HTMLElement;
    const lupe = screen.getByRole("button", { name: "Ort suchen" });
    const original = document.elementFromPoint;
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => lupe,
    });
    try {
      fireEvent.pointerDown(screen.getByRole("button", { name: /Bahnhof Bozen/ }), {
        button: 0,
        pointerId: 1,
        clientX: 10,
        clientY: 10,
      });
      fireEvent.pointerMove(stage, { pointerId: 1, clientX: 300, clientY: 300 });
      fireEvent.pointerUp(stage, { pointerId: 1, clientX: 300, clientY: 300 });
    } finally {
      if (original) {
        Object.defineProperty(document, "elementFromPoint", {
          configurable: true,
          value: original,
        });
      } else {
        delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
      }
    }

    const menu = screen.getByTestId("ring-picker-menu");
    expect(menu).toHaveAttribute("data-picker", "search");
    await userEvent.type(
      within(menu).getByPlaceholderText("Haltestelle, Adresse, Straße"),
      "Hauptplatz",
    );
    await userEvent.click(await within(menu).findByRole("option", { name: /Neumarkt/ }));

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][0].id).toBe("1");
    expect(onSearch.mock.calls[0][1].id).toBe("streetID:28:1");
  });

  test("Stern im Suchfeld legt einen Favoriten an", async () => {
    /*
      Wunsch 21.12.: Favoriten entstehen in der Schnellwahl über den Stern im
      Suchfeld (wie in der normalen Maske). Die Kugel erscheint sofort am Ring.
    */
    render(<RingSearch {...base} here={null} />);

    await userEvent.click(screen.getByRole("button", { name: "Ort suchen" }));
    const menu = screen.getByTestId("ring-picker-menu");
    await userEvent.type(
      within(menu).getByPlaceholderText("Haltestelle, Adresse, Straße"),
      "Hauptplatz",
    );
    const option = (await within(menu).findByRole("option", { name: /Neumarkt, Hauptplatz 1/ })) as HTMLElement;
    // Der Stern steht neben dem Option-Knopf in derselben Zeile.
    const zeile = option.closest("li") as HTMLElement;
    await userEvent.click(within(zeile).getByRole("button", { name: "Zu Favoriten hinzufügen" }));

    const saved = JSON.parse(window.localStorage.getItem("fahrplan:favorites") ?? "[]") as Array<{
      id: string;
    }>;
    expect(saved.map((eintrag) => eintrag.id)).toEqual(["streetID:28:1", "1", "2"]);
    /*
      Das Suchfeld bleibt beim Stern offen; der Ring ist solange `inert`,
      steht aber schon mit der neuen Kugel im DOM.
    */
    expect(document.querySelector('[data-ring-id="streetID:28:1"] button')).toBeInTheDocument();
  });

  test("langes Halten entfernt die temporäre Kugel ohne Favorit zu löschen", async () => {
    render(<RingSearch {...base} here={null} />);

    await userEvent.click(screen.getByRole("button", { name: "Ort suchen" }));
    const menu = screen.getByTestId("ring-picker-menu");
    await userEvent.type(
      within(menu).getByPlaceholderText("Haltestelle, Adresse, Straße"),
      "Hauptplatz",
    );
    await userEvent.click(await within(menu).findByRole("option", { name: /Neumarkt/ }));
    const temp = screen.getByRole("button", { name: /Neumarkt, Hauptplatz 1/ });

    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(temp, { button: 0, clientX: 10, clientY: 10 });
      act(() => {
        vi.advanceTimersByTime(600);
      });
      fireEvent.click(screen.getByRole("button", { name: /Favorit entfernen/ }));
    } finally {
      vi.useRealTimers();
    }

    expect(screen.queryByRole("button", { name: /Neumarkt, Hauptplatz 1/ })).not.toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem("fahrplan:favorites") ?? "[]") as Array<{
      id: string;
    }>;
    expect(saved.map((eintrag) => eintrag.id)).toEqual(["1", "2"]);
  });

  test("Info-Knopf oben rechts erklaert die Schnellwahl", async () => {
    /*
      Wunsch 17.12.: „Zwei Punkte verbinden …" und „Noch keine Favoriten …"
      wandern aus der Karte in ein Info-Popover — der Knopf sitzt oben rechts.
    */
    render(<RingSearch {...base} here={null} />);

    expect(screen.queryByText(/Kreise antippen/)).not.toBeInTheDocument();
    const knopf = screen.getByRole("button", { name: "So funktioniert die Schnellwahl" });
    expect(knopf).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(knopf);
    expect(knopf).toHaveAttribute("aria-expanded", "true");
    // Titel ueber den Zeilen (Wunsch 17.12.).
    expect(screen.getByRole("note")).toHaveTextContent("Schnellwahl");
    expect(screen.getByRole("note")).toHaveTextContent("Verbindung: antippen oder ziehen");
    expect(screen.getByRole("note")).toHaveTextContent("Abfahrten: Doppelklick");
    expect(screen.getByRole("note")).toHaveTextContent("Plus: neuer Favorit");
    expect(screen.getByRole("note")).toHaveTextContent("Lange drücken: Favorit entfernen");
    // Nur der Titel ist hervorgehoben, der Fliesstext nicht (Wunsch 17.12.).
    const zeilen = [...screen.getByRole("note").querySelectorAll("p")];
    expect(zeilen[0].className).toContain("font-semibold");
    expect(zeilen.slice(1).every((el) => !el.className.includes("font-semibold"))).toBe(true);

    // Schmaler als zuvor (w-52 statt w-64) und der Ring dahinter geblurrt
    // (Wunsch 19.12.).
    expect(screen.getByRole("note").className).toContain("w-52");
    const stage = screen.getByTestId("ring-search").querySelector(".ring-stage");
    expect(stage).toHaveAttribute("data-blurred", "1");
    expect(stage?.className).toContain("blur-[3px]");

    // Tipp daneben schliesst wieder.
    await userEvent.click(screen.getByTestId("ring-search"));
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  test("Lupe und Plus sitzen unten, das Plus unten rechts", () => {
    const lesen = (name: string) => {
      const knopf = screen.getByRole("button", { name });
      const punkt = knopf.parentElement as HTMLElement;
      return { x: parseFloat(punkt.style.left), y: parseFloat(punkt.style.top) };
    };

    // Zwei Halte: das Plus steht unten, die Lupe links daneben.
    const { unmount } = render(<RingSearch {...base} here={null} />);
    const plusZwei = lesen("Neuer Favorit");
    const lupeZwei = lesen("Ort suchen");
    expect(plusZwei.y).toBeGreaterThan(50);
    expect(plusZwei.x).toBeCloseTo(50, 0);
    expect(lupeZwei.x).toBeLessThan(50);
    unmount();

    // Drei Halte: das Plus unten rechts, die Lupe unten links.
    window.localStorage.setItem(
      "fahrplan:favorites",
      JSON.stringify([...FAVORITES, { id: "3", name: "Bahnhof Brixen", place: "Brixen" }]),
    );
    render(<RingSearch {...base} here={null} />);
    const plusDrei = lesen("Neuer Favorit");
    const lupeDrei = lesen("Ort suchen");
    expect(plusDrei.y).toBeGreaterThan(50);
    expect(plusDrei.x).toBeGreaterThan(50);
    expect(lupeDrei.y).toBeGreaterThan(50);
    expect(lupeDrei.x).toBeLessThan(50);
  });

  test("fuenf Kreise bleiben zugeklappt gross, erst sechs werden klein", () => {
    const favorites = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        id: `f${i}`,
        name: `Halt ${i}`,
        place: "Bozen",
      }));

    // Drei Favoriten + eigene Mitte + Plus = fuenf Kreise.
    window.localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites(3)));
    const fuenf = render(<RingSearch {...base} here={null} compact />);
    expect(fuenf.container.querySelector("[data-search-card]")).not.toHaveAttribute(
      "data-small",
      "1",
    );
    fuenf.unmount();

    // Vier Favoriten + eigene Mitte + Plus = sechs Kreise: jetzt kleiner.
    window.localStorage.setItem("fahrplan:favorites", JSON.stringify(favorites(4)));
    const sechs = render(<RingSearch {...base} here={null} compact />);
    expect(sechs.container.querySelector("[data-search-card]")).toHaveAttribute(
      "data-small",
      "1",
    );
  });

  test("fuenf Favoriten: kein Plus mehr, die Lupe bleibt", () => {
    const fuenf = Array.from({ length: 5 }, (_, i) => ({
      id: `f${i}`,
      name: `Halt ${i}`,
      place: "Bozen",
    }));
    window.localStorage.setItem("fahrplan:favorites", JSON.stringify(fuenf));

    render(<RingSearch {...base} here={null} />);

    expect(screen.queryByRole("button", { name: "Neuer Favorit" })).not.toBeInTheDocument();
    // Suchen bleibt immer möglich (Wunsch 21.12.).
    expect(screen.getByRole("button", { name: "Ort suchen" })).toBeInTheDocument();
  });

  test("langes Halten zeigt ein Minus, das den Favoriten entfernt", () => {
    vi.useFakeTimers();
    try {
      render(<RingSearch {...base} here={null} />);
      const kreis = screen.getByRole("button", { name: /Bahnhof Bozen/ });

      fireEvent.pointerDown(kreis, { button: 0, clientX: 10, clientY: 10 });
      act(() => {
        vi.advanceTimersByTime(600);
      });

      fireEvent.click(screen.getByRole("button", { name: /Favorit entfernen/ }));

      expect(screen.queryByRole("button", { name: /Bahnhof Bozen/ })).not.toBeInTheDocument();
      // Der andere Favorit bleibt.
      expect(screen.getByRole("button", { name: /Therme Meran/ })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  test("Loesch-Markierung verschwindet bei einem Tipp daneben", () => {
    /*
      Wunsch 20.12.: Wer den Loeschmodus oeffnet und sich dann anders
      entscheidet (Tipp daneben, auf einen anderen Kreis oder die Karte),
      verlaesst ihn wieder. Nur der markierte Kreis samt Minus haelt ihn.
    */
    vi.useFakeTimers();
    try {
      render(<RingSearch {...base} here={null} />);
      const kreis = screen.getByRole("button", { name: /Bahnhof Bozen/ });
      const anderer = screen.getByRole("button", { name: /Therme Meran/ });

      fireEvent.pointerDown(kreis, { button: 0, clientX: 10, clientY: 10 });
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(screen.getByRole("button", { name: /Favorit entfernen/ })).toBeInTheDocument();

      // Tipp auf einen anderen Kreis: die Markierung geht weg.
      fireEvent.pointerDown(anderer, { button: 0, clientX: 20, clientY: 20 });
      expect(screen.queryByRole("button", { name: /Favorit entfernen/ })).not.toBeInTheDocument();

      // Nochmal markieren, dann ausserhalb der Kreise tippen.
      fireEvent.pointerDown(kreis, { button: 0, clientX: 10, clientY: 10 });
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(screen.getByRole("button", { name: /Favorit entfernen/ })).toBeInTheDocument();

      fireEvent.pointerDown(document.body, { button: 0, clientX: 2, clientY: 2 });
      expect(screen.queryByRole("button", { name: /Favorit entfernen/ })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  test("Markierung bleibt beim Tipp auf denselben Kreis erhalten", () => {
    // Der markierte Kreis selbst ist ausgenommen: erst ein zweiter Tipp hebt auf.
    vi.useFakeTimers();
    try {
      render(<RingSearch {...base} here={null} />);
      const kreis = screen.getByRole("button", { name: /Bahnhof Bozen/ });

      fireEvent.pointerDown(kreis, { button: 0, clientX: 10, clientY: 10 });
      act(() => {
        vi.advanceTimersByTime(600);
      });
      const minus = screen.getByRole("button", { name: /Favorit entfernen/ });
      expect(minus).toBeInTheDocument();

      // Tipp auf das Minus selbst wuerde loeschen; hier nur pruefen, dass der
      // markierte Kreis samt Knopf von der „daneben"-Regel ausgenommen ist.
      fireEvent.pointerDown(minus, { button: 0, clientX: 10, clientY: 10 });
      expect(screen.getByRole("button", { name: /Favorit entfernen/ })).toBeInTheDocument();

      // Tipp auf denselben Kreis hebt die Markierung auf.
      fireEvent.pointerDown(kreis, { button: 0, clientX: 10, clientY: 10 });
      expect(screen.queryByRole("button", { name: /Favorit entfernen/ })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  test("Doppeltipp auf einen Kreis zeigt die Abfahrten von dort", async () => {
    const onDepartures = vi.fn();
    render(<RingSearch {...base} here={null} onDepartures={onDepartures} />);

    const kreis = screen.getByRole("button", { name: /Bahnhof Bozen/ });
    await userEvent.click(kreis);
    await userEvent.click(kreis);

    expect(onDepartures).toHaveBeenCalledTimes(1);
    expect(onDepartures.mock.calls[0][0].id).toBe("1");
  });

  test("einfacher Tipp auf denselben Kreis hebt die Auswahl nur auf", async () => {
    const onDepartures = vi.fn();
    render(<RingSearch {...base} here={null} onDepartures={onDepartures} />);

    const kreis = screen.getByRole("button", { name: /Bahnhof Bozen/ });
    await userEvent.click(kreis);
    // Zeitfenster verstreichen lassen: kein Doppeltipp.
    await new Promise((resolve) => setTimeout(resolve, 500));
    await userEvent.click(kreis);

    expect(onDepartures).not.toHaveBeenCalled();
  });

  test("zugeklappt gibt es nur die Lupe, kein Plus", () => {
    render(<RingSearch {...base} here={null} compact />);

    expect(screen.getByRole("button", { name: "Ort suchen" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Neuer Favorit" })).not.toBeInTheDocument();
  });


  test("Escape zeigt wieder die Suchmaske", async () => {
    const onShowMask = vi.fn();
    render(<RingSearch {...base} here={null} onShowMask={onShowMask} />);
    await userEvent.keyboard("{Escape}");
    expect(onShowMask).toHaveBeenCalled();
  });
});
