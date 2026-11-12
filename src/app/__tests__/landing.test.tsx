import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import LandingPage from "../[locale]/landing/page";
import { withI18n } from "@/i18n/testing";

const seite = (locale: string) => LandingPage({ params: Promise.resolve({ locale }) });

describe("Landing Page", () => {
  test("führt in die Fahrplanauskunft und nennt die Sprache der Adresse", async () => {
    render(withI18n(await seite("it"), "it"));
    // Der Hauptknopf zeigt in die App, und zwar in denselben Sprachabschnitt.
    const haupt = screen.getByRole("link", { name: /Cerca un collegamento/i });
    expect(haupt).toHaveAttribute("href", "/it/orari");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Il tuo autobus arriva tra 3 minuti.");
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
});
