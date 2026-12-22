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
    const haupt = screen.getAllByRole("link", { name: /Cerca un collegamento/i })[0];
    expect(haupt).toHaveAttribute("href", "/it/orari");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "L'Alto Adige si muove. Tu sai quando.",
    );
  });

  /*
    Die Sektionen tragen die Seite: Live-Ticker, Schnellwahl, Fahrtbegleiter.
    Ihre Überschriften kommen aus dem Katalog, nie als Rohtext.
  */
  test("zeigt Ticker, Schnellwahl und Fahrtbegleiter in allen Sprachen", async () => {
    for (const [locale, texte] of [
      ["de", ["Gerade jetzt", "Ein Tipp statt Suchen.", "Der Begleiter denkt mit."]],
      [
        "it",
        ["Proprio ora", "Un tocco invece di cercare.", "Il compagno di viaggio pensa a tutto."],
      ],
      ["en", ["Right now", "One tap instead of searching.", "The companion does the remembering."]],
    ] as const) {
      const { unmount } = render(withI18n(await seite(locale), locale));
      for (const text of texte) {
        expect(screen.getByText(text), `${locale}: ${text}`).toBeInTheDocument();
      }
      expect(document.body.textContent).not.toContain("landing.");
      unmount();
    }
  });

  /*
    Die Rubriken sind nummeriert und in einer festen Reihenfolge: 01 Schnellwahl,
    02 Fahrtbegleiter, 03 Karte, 04 Funktionen, 05 Ansichten, 06 Installieren,
    07 Fragen. Die Nummer ist der Anker des Blattes — sie darf nicht mit den
    Inhalten verrutschen.
  */
  test("nummeriert die Rubriken der Reihe nach", async () => {
    const { container } = render(withI18n(await seite("de"), "de"));
    const nummern = [...container.querySelectorAll(".fp-sechead__num")].map(
      (x) => x.textContent,
    );
    expect(nummern).toEqual(["01", "02", "03", "04", "05", "06", "07"]);
    // Genau eine H1; jede Rubrik darunter ist eine H2.
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(7);
  });

  /*
    Der Filmstreifen zeigt fuenf Gruppen mit je einer Aufnahme. Es gibt keinen
    Bildwechsel mehr — also auch keinen Pause-Knopf und keine Punktreihe.
  */
  test("zeigt die Ansichten als Filmstreifen ohne Bildwechsel", async () => {
    const { container } = render(withI18n(await seite("de"), "de"));
    expect(container.querySelectorAll(".fp-strip__item")).toHaveLength(5);
    expect(screen.queryByRole("button", { name: /Bildwechsel/ })).toBeNull();
  });

  test("zeigt echte Aufnahmen aus der App", async () => {
    const { container } = render(withI18n(await seite("de"), "de"));
    const bilder = [...container.querySelectorAll("img")].map((x) => x.getAttribute("src") ?? "");
    // Die fuenf Gruppen im Streifen plus die Telefon-Aufnahme des Begleiters.
    for (const name of ["suche", "abfahrten", "verbindungen", "fahrbegleiter", "meldungen"]) {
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
    expect(quellen).toHaveLength(5);
    expect(quellen.every((q) => q?.includes("-dark-de.webp"))).toBe(true);
    delete document.documentElement.dataset.theme;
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
    expect(css.slice(media, media + 600)).toMatch(/\.fp-title__word \{\s*animation: none;/);
  });

  /*
    Mobil wischt der Streifen mit Snap, ab 900 px stehen alle fuenf
    nebeneinander. Der Test haengt an den beiden Stellschrauben, die das
    entscheiden — faellt eine weg, laufen die Bilder wieder aus dem Raster.
  */
  test("laesst den Filmstreifen mobil einrasten und spannt ihn ab 900 px auf", () => {
    const css = readFileSync("src/components/landing/landing.css", "utf8");
    expect(css).toMatch(/\.fp-strip \{[^}]*scroll-snap-type:\s*x mandatory;/);
    const start = css.indexOf(".fp-strip {");
    const media = css.indexOf("@media (min-width: 900px)", start);
    expect(media).toBeGreaterThan(-1);
    expect(css.slice(media, media + 200)).toMatch(/grid-auto-columns:\s*minmax\(0, 1fr\)/);
  });

  test("bietet die Sprachen als Links an", async () => {
    render(withI18n(await seite("en"), "en"));
    expect(screen.getByRole("link", { name: "DE" })).toHaveAttribute("href", "/de/landing");
    expect(screen.getByRole("link", { name: "IT" })).toHaveAttribute("href", "/it/landing");
  });

  test("klaert vier Fragen", async () => {
    const { container } = render(withI18n(await seite("de"), "de"));
    expect(container.querySelectorAll(".fp-faq details")).toHaveLength(4);
  });
});
