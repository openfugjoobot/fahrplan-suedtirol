import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    Ticker und Ring fragen Abfahrten ab. Im Test gibt es keinen Server — eine
    leere, aber gueltige Antwort haelt die Effekte ruhig (sonst warnt React
    ueber Zustandsaenderungen nach dem Unmount).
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
    const haupt = screen.getByRole("link", { name: /Cerca un collegamento/i });
    expect(haupt).toHaveAttribute("href", "/it/orari");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "L'Alto Adige si muove. Tu sai quando.",
    );
  });

  /*
    Die drei neuen Sektionen tragen die Seite: Live-Ticker, Schnellwahl,
    Fahrtbegleiter. Ihre Überschriften kommen aus dem Katalog, nie als Rohtext.
  */
  test("zeigt Ticker, Schnellwahl und Fahrtbegleiter in allen Sprachen", async () => {
    for (const [locale, texte] of [
      ["de", ["Gerade jetzt", "Ein Tipp statt Suchen.", "Deine Fahrt begleitet sich selbst."]],
      ["it", ["Proprio ora", "Un tocco invece di cercare.", "Il viaggio si accompagna da solo."]],
      ["en", ["Right now", "One tap instead of searching.", "Your trip keeps you company."]],
    ] as const) {
      const { unmount } = render(withI18n(await seite(locale), locale));
      for (const text of texte) {
        expect(screen.getByText(text), `${locale}: ${text}`).toBeInTheDocument();
      }
      expect(document.body.textContent).not.toContain("landing.");
      unmount();
    }
  });

  test("der Slider laesst sich dauerhaft pausieren", async () => {
    render(withI18n(await seite("de"), "de"));
    fireEvent.click(screen.getByRole("button", { name: "Bildwechsel pausieren" }));
    expect(screen.getByRole("button", { name: "Bildwechsel fortsetzen" })).toBeInTheDocument();
  });

  test("zeigt echte Aufnahmen aus der App", async () => {
    const { container } = render(withI18n(await seite("de"), "de"));
    const bilder = [...container.querySelectorAll("img")].map((x) => x.getAttribute("src") ?? "");
    // Alle Ansichten im Slider plus das Zeichen in der Kopfzeile.
    for (const name of [
      "karte", "suche", "schnellwahl",
      "umkreis", "abfahrten", "verlauf",
      "verbindungen", "details", "filter",
      "fahrbegleiter", "begleiter-karte", "fahrzeuge",
      "tarife", "meldungen", "fahrtenbuch",
    ]) {
      expect(bilder.some((b) => b.includes(name)), name).toBe(true);
    }
  });

  /*
    Die Ansichten stehen in Dreiergruppen, und auf dem Desktop zeigt der
    Slider drei Bilder je Seite. Die Punkte zaehlen deshalb SEITEN. Im Test
    gibt es kein matchMedia, also ein Bild je Seite — 15 Punkte fuer 15
    Ansichten. Gaebe es einen Punkt je Gruppe, waeren es fuenf.
  */
  test("zaehlt die Punkte nach Seiten, nicht nach Bildern", async () => {
    render(withI18n(await seite("de"), "de"));
    expect(screen.getAllByRole("button", { name: /^Bild \d+$/ })).toHaveLength(15);
  });

  /*
    Mit Maus und breitem Fenster sind es drei Bilder je Seite: fuenf Punkte,
    und die Unterschrift nennt die Gruppe statt des linken Bildes.
  */
  test("auf dem Desktop sind die Punkte die Gruppen", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
    render(withI18n(await seite("de"), "de"));
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: /^Bild \d+$/ })).toHaveLength(5),
    );
    expect(screen.getByText("Suchen und finden")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  /*
    Fuenfzehn Punkte passen nicht in 340 px. Vorher stauchte `flex-shrink`
    sie auf 15 px — unter das eigene 24-px-Ziel, unbemerkt wegen
    `overflow-x: clip` (gemessen 22.12.). Der Test haengt an den beiden
    Stellschrauben, die das verhindern.
  */
  test("haelt die Punkte auf 24 px und laesst die Reihe umbrechen", () => {
    const css = readFileSync("src/components/landing/landing.css", "utf8");
    expect(css).toMatch(/\.fp-slider__dots \{[^}]*flex-wrap:\s*wrap;/);
    expect(css).toMatch(/\.fp-slider__dot \{[^}]*flex:\s*0 0 24px;/);
  });

  /*
    Die Titel-Staffelung ist reine CSS-Bewegung. Bei „Bewegung reduzieren"
    muss sie aus sein, sonst blitzt der Hero im a11y-Lauf (der genau in
    diesem Modus laeuft) in halber Deckkraft auf.
  */
  test("schaltet die Titel-Animation bei reduzierter Bewegung ab", () => {
    const css = readFileSync("src/components/landing/landing.css", "utf8");
    const start = css.indexOf(".fp-title__word {");
    expect(start).toBeGreaterThan(-1);
    const media = css.indexOf("@media (prefers-reduced-motion: reduce)", start);
    expect(media).toBeGreaterThan(-1);
    expect(css.slice(media, media + 400)).toMatch(/\.fp-title__word \{ animation: none; \}/);
  });

  test("bietet die Sprachen als Links an", async () => {
    render(withI18n(await seite("en"), "en"));
    expect(screen.getByRole("link", { name: "DE" })).toHaveAttribute("href", "/de/landing");
    expect(screen.getByRole("link", { name: "IT" })).toHaveAttribute("href", "/it/landing");
  });

  /*
    Der Slider war hoeher als der Bildschirm (12.11.). Die Kachelbreite ist
    jetzt gedeckelt; das CSS allein prueft kein Unit-Test, deshalb haengt der
    Test an der Stellschraube: `--fp-slider-max` ab 900 px. Aendert jemand den
    Wert zurueck auf `none`, faellt das hier auf, bevor es wieder ein Bild
    hoch wird.
  */
  test("deckelt die Breite der Slider-Bilder auf dem Desktop", () => {
    const css = readFileSync("src/components/landing/landing.css", "utf8");
    /*
      Genau der Media-Block, in dem die Landing-Screens stehen — nicht der
      erste `min-width: 900px`-Block der Datei (davon gibt es mehrere).
    */
    const start = css.indexOf(".fp-landing__screens--single");
    expect(start).toBeGreaterThan(-1);
    const danach = css.indexOf("@media (min-width: 900px)", start);
    expect(danach).toBeGreaterThan(-1);
    /*
      Auf die Deklaration anker`n (Zeilenanfang, kein Kommentar). Der Wert
      `250px` steht auch im Kommentar darueber — genau daran ist die erste
      Fassung dieses Tests gruen geblieben, als der Wert schon `none` war.
    */
    const block = css.slice(danach, danach + 600);
    expect(block).toMatch(/^\s*--fp-slider-max:\s*\d+px;/m);
    expect(block).not.toMatch(/^\s*--fp-slider-max:\s*none;/m);
  });
});
