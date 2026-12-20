import { describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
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
  test("führt in die Fahrplanauskunft und nennt die Sprache der Adresse", async () => {
    render(withI18n(await seite("it"), "it"));
    // Der Hauptknopf zeigt in die App, und zwar in denselben Sprachabschnitt.
    const haupt = screen.getByRole("link", { name: /Cerca un collegamento/i });
    expect(haupt).toHaveAttribute("href", "/it/orari");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Bus e treni in Alto Adige");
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
    for (const name of ["karte", "suche", "abfahrten", "verlauf", "verbindungen", "details", "meldungen"]) {
      expect(bilder.some((b) => b.includes(name)), name).toBe(true);
    }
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
    const css = readFileSync("src/app/globals.css", "utf8");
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
