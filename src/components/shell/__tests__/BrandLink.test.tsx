import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { BrandLink } from "../BrandLink";
import { withI18n } from "@/i18n/testing";

/**
 * Die Marke zeigt im Dunkelmodus eine andere Fassung des Zeichens (helle
 * Kachel statt blauer). Diese Wahl darf NICHT von React-State abhaengen:
 * der Server kennt `localStorage` nicht, lieferte deshalb immer die blaue
 * Kachel, und im Dunkelmodus blitzte sie beim Neuladen kurz auf, bis die
 * Hydration tauschte (gemeldet 21.12.). Beide Zeichen stehen im HTML, CSS
 * entscheidet ueber `[data-theme]` am <html>.
 */
describe("BrandLink", () => {
  const klassen = (el: HTMLElement): string[] => el.className.split(/\s+/);

  test("beide Zeichen stehen im HTML — die Wahl trifft CSS, nicht React", () => {
    render(withI18n(<BrandLink href="/de/fahrplan" />));

    const hell = screen.getByTestId("brand-icon-light");
    const dunkel = screen.getByTestId("brand-icon-dark");

    /*
      Beide sind dekorativ (`alt=""`): der Link traegt den Namen, die Bilder
      wuerden ihn sonst doppelt vorlesen.
    */
    expect(hell).toHaveAttribute("alt", "");
    expect(dunkel).toHaveAttribute("alt", "");

    /*
      Klasse fuer Klasse pruefen, nicht per `toContain`: „hidden" steckt auch
      in `[[data-theme=dark]_&]:hidden`.
    */
    expect(klassen(hell)).not.toContain("hidden");
    expect(klassen(hell)).toContain("[[data-theme=dark]_&]:hidden");
    expect(klassen(dunkel)).toContain("hidden");
    expect(klassen(dunkel)).toContain("[[data-theme=dark]_&]:block");
  });

  test("kein Effekt, kein Beobachter: das Markup haengt nicht am Theme", () => {
    /*
      Ein `useEffect`, der `data-theme` liest und den Zustand nachzieht, war
      genau die Ursache des Blitzes. Wer ihn wieder einbaut, faellt hier auf:
      der Baum ist vor und nach dem Wechsel derselbe, weil er es gar nicht
      beobachtet.
    */
    document.documentElement.dataset.theme = "dark";
    const { container, unmount } = render(withI18n(<BrandLink href="/de/fahrplan" />));
    const dunkelMarkup = container.innerHTML;

    document.documentElement.dataset.theme = "light";
    const zweiter = render(withI18n(<BrandLink href="/de/fahrplan" />));

    expect(zweiter.container.innerHTML).toBe(dunkelMarkup);
    unmount();
    zweiter.unmount();
    delete document.documentElement.dataset.theme;
  });
});
