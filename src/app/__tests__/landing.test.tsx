import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import LandingPage from "../[locale]/landing/page";
import { withI18n } from "@/i18n/testing";

/*
  Der App-Einstieg nutzt `useRouter` und entscheidet danach, ob er zur Auskunft
  springt. Im Test gibt es keinen Router — ein leerer Ersatz genügt, weil hier
  kein Standalone-Fenster simuliert wird.
*/
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {} }) }));

const seite = (locale: string) => LandingPage({ params: Promise.resolve({ locale }) });

describe("Landing Page", () => {
  /*
    Ticker und Ring fragen Halte ab. Im Test gibt es keinen Server — eine
    leere, aber gültige Antwort hält die Effekte ruhig (sonst warnt React über
    Zustandsänderungen nach dem Unmount).
  */
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ stop: "Bahnhof Bozen", departures: [] }),
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("führt in die Fahrplanauskunft und nennt die Sprache der Adresse", async () => {
    render(withI18n(await seite("it"), "it"));
    // Der Hauptknopf zeigt in die App, und zwar in denselben Sprachabschnitt.
    const haupt = screen.getAllByRole("link", { name: /Trova un collegamento/i })[0];
    expect(haupt).toHaveAttribute("href", "/it/orari");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "L'Alto Adige si muove. E tu sai come arrivarci.",
    );
  });

  /*
    Unter den Knöpfen steht die Zeile, die die drei Einwände vorwegnimmt. Sie
    ist eigener Text und nicht mehr Teil des Vorspanns — sonst stünde sie
    zweimal.
  */
  test("nennt Kosten, Konto und Werbung als eigene Zeile", async () => {
    const { container } = render(withI18n(await seite("de"), "de"));
    const zeile = container.querySelector(".fp-hero__trust");
    expect(zeile).toHaveTextContent("Kostenlos, ohne Anmeldung und ohne Werbung.");
    expect(screen.getByText(/Finde deine Verbindung/)).not.toHaveTextContent("Kostenlos");
  });

  /*
    Die Sektionen tragen die Seite: Live-Ticker, Ring, Fahrtbegleiter.
    Ihre Überschriften kommen aus dem Katalog, nie als Rohtext.
  */
  test("zeigt Ticker, Ring und Fahrtbegleiter in allen Sprachen", async () => {
    for (const [locale, texte] of [
      [
        "de",
        [
          "Der nächste Bus ist näher, als du denkst.",
          "Zwei Haltestellen. Dein Weg ist gefunden.",
          "Einsteigen, umsteigen, ankommen. Er begleitet dich.",
        ],
      ],
      [
        "it",
        [
          "Il prossimo autobus è più vicino di quanto pensi.",
          "Due fermate. Il tuo percorso è pronto.",
          "Salire, cambiare, arrivare. Lui ti accompagna.",
        ],
      ],
      [
        "en",
        [
          "The next bus is closer than you think.",
          "Two stops. Your route is found.",
          "Get on, change, arrive. It takes you there.",
        ],
      ],
    ] as const) {
      const { unmount } = render(withI18n(await seite(locale), locale));
      for (const text of texte) {
        expect(screen.getAllByText(text).length, `${locale}: ${text}`).toBeGreaterThan(0);
      }
      expect(document.body.textContent).not.toContain("landing.");
      unmount();
    }
  });

  /*
    Die Rubriken sind nummeriert und in einer festen Reihenfolge: 01 In der
    Nähe, 02 Der Ring, 03 Fahrtbegleiter, 04 Funktionen, 05 Ansichten, 06
    Installieren, 07 Fragen. Die Nummer ist der Anker des Blattes — sie darf
    nicht mit den Inhalten verrutschen.
  */
  test("nummeriert die Abschnitte der Reihe nach", async () => {
    const { container } = render(withI18n(await seite("de"), "de"));
    const nummern = [...container.querySelectorAll(".fp-sechead__num")].map(
      (x) => x.textContent,
    );
    expect(nummern).toEqual(["01", "02", "03", "04", "05", "06", "07"]);
    // Genau eine H1; jeder Abschnitt darunter ist eine H2.
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(7);
  });

  /*
    Das Karussell zeigt zehn echte Aufnahmen. Es läuft nicht von selbst — also
    gibt es keine Bildwechsel-Schaltfläche und keine Punktreihe.
  */
  test("zeigt die Ansichten als Karussell ohne Autoplay", async () => {
    const { container } = render(withI18n(await seite("de"), "de"));
    expect(container.querySelectorAll(".fp-strip__item")).toHaveLength(10);
    expect(screen.queryByRole("button", { name: /Bildwechsel/ })).toBeNull();
    // Die Pfeile schieben genau eine Kachel weiter.
    expect(screen.getByRole("button", { name: "Vorige Ansicht" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nächste Ansicht" })).toBeInTheDocument();
  });

  test("zeigt echte Aufnahmen aus der App", async () => {
    const { container } = render(withI18n(await seite("de"), "de"));
    const bilder = [...container.querySelectorAll("img")].map((x) => x.getAttribute("src") ?? "");
    // Die zehn Aufnahmen im Karussell plus die Telefon-Aufnahme des Begleiters.
    for (const name of [
      "suche",
      "schnellwahl",
      "abfahrten",
      "verbindungen",
      "details",
      "fahrbegleiter",
      "karte",
      "meldungen",
      "tarife",
      "fahrtenbuch",
    ]) {
      expect(bilder.some((b) => b.includes(name)), name).toBe(true);
    }
  });

  /*
    Die Aufnahmen folgen dem Farbschema der App (`data-theme`), nicht dem des
    Betriebssystems — sonst zeigte die Seite helle Bilder einer dunklen App.
  */
  test("nimmt die Aufnahmen im gespeicherten Farbschema", async () => {
    document.documentElement.dataset.theme = "dark";
    const { container } = render(withI18n(await seite("de"), "de"));
    const quellen = [...container.querySelectorAll(".fp-strip img")].map((x) =>
      x.getAttribute("src"),
    );
    expect(quellen).toHaveLength(10);
    expect(quellen.every((q) => q?.includes("-dark-de.webp"))).toBe(true);
    delete document.documentElement.dataset.theme;
  });

  /*
    Mobil wischt das Karussell mit Snap; am Desktop stehen mehrere Kacheln
    nebeneinander und der Streifen bleibt scrollbar. Der Test hängt an den
    beiden Stellschrauben, die das entscheiden.
  */
  test("laesst das Karussell mobil einrasten und spannt es ab 900 px auf", () => {
    const css = readFileSync("src/components/landing/landing.css", "utf8");
    expect(css).toMatch(/\.fp-strip \{[^}]*scroll-snap-type:\s*x mandatory;/);
    const start = css.indexOf(".fp-strip {");
    const media = css.indexOf("@media (min-width: 900px)", start);
    expect(media).toBeGreaterThan(-1);
    expect(css.slice(media, media + 220)).toMatch(/grid-auto-columns:\s*minmax\(220px, 24%\)/);
  });

  /*
    Pull-to-Refresh: auf der Landing erlaubt, in der Auskunft nicht. Die App
    schaltet die Geste global ab, weil sie mitten im Bedienen neu laedt; die
    Landing ist eine Leseseite und gibt sie ueber `:has(.fp-landing)` wieder
    frei (Wunsch 25.12.).
  */
  test("erlaubt Pull-to-Refresh nur auf der Landing Page", () => {
    const global = readFileSync("src/app/globals.css", "utf8");
    const landing = readFileSync("src/components/landing/landing.css", "utf8");
    expect(global).toMatch(/overscroll-behavior:\s*none/);
    expect(landing).toMatch(
      /html:has\(\.fp-landing\),\s*body:has\(\.fp-landing\)\s*\{[^}]*overscroll-behavior-y:\s*auto/,
    );
  });

  /*
    Die Ringfläche ist auf dem Handy ein grosses weisses Quadrat. Mit
    `touch-none` auf der Bühne scrollte die Seite dort nicht (gemeldet 24.12.):
    die freie Fläche nimmt `pan-y`, die Halte bleiben `none`, sonst fiele die
    Zieh-Geste nach unten aus.
  */
  test("laesst die Seite mobil ueber der freien Ringflaeche scrollen", () => {
    const css = readFileSync("src/components/landing/landing.css", "utf8");
    const base = css.indexOf(".fp-instrument__ring .ring-stage");
    const start = css.indexOf("@media (max-width: 899px)", base);
    expect(start).toBeGreaterThan(-1);
    const block = css.slice(start, start + 600);
    expect(block).toMatch(/\.fp-instrument__ring \.ring-stage \{\s*touch-action:\s*pan-y;/);
    expect(block).toMatch(/\[data-ring-id\]\s*\{[^}]*touch-action:\s*none;/);
  });

  test("bietet die Sprachen als Links an", async () => {
    render(withI18n(await seite("en"), "en"));
    expect(screen.getByRole("link", { name: "DE" })).toHaveAttribute("href", "/de/landing");
    expect(screen.getByRole("link", { name: "IT" })).toHaveAttribute("href", "/it/landing");
  });

  test("klaert sechs Fragen", async () => {
    const { container } = render(withI18n(await seite("de"), "de"));
    expect(container.querySelectorAll(".fp-faq details")).toHaveLength(6);
    expect(screen.getByText("Kann ich eine Verbindung teilen?")).toBeInTheDocument();
    expect(screen.getByText("Funktioniert die App auch ohne Internet?")).toBeInTheDocument();
    // Der Vorspann steht im Sektionskopf, nicht als erste Frage.
    expect(screen.getByText(/Du hast noch Fragen\?/)).toBeInTheDocument();
  });
});
