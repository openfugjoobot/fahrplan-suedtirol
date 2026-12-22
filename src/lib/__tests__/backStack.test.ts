import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BACK_STATE_KEY,
  backStackZuruecksetzen,
  oeffneEbene,
  schliesseEbene,
} from "../backStack";

/**
 * Die Zurueck-Taste arbeitet auf der echten Session-History. Die Tests
 * benutzen deshalb `window.history` (jsdom) statt eines Mocks — nur so laesst
 * sich pruefen, dass Schliessen und Zurueck dieselbe Buchhaltung teilen.
 */

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function marker(): unknown {
  return (window.history.state as Record<string, unknown> | null)?.[BACK_STATE_KEY];
}

/** jsdom fuehrt Verlaufs-Spruenge asynchron aus — auf das Ergebnis warten. */
async function warteAufMarke(wert: unknown): Promise<void> {
  for (let i = 0; i < 100; i += 1) {
    if (marker() === wert) return;
    await tick();
  }
  throw new Error(`Verlauf blieb bei ${String(marker())}, erwartet ${String(wert)}`);
}

describe("backStack", () => {
  beforeEach(async () => {
    backStackZuruecksetzen();
    // Eigener Ausgangspunkt: jeder Test kennt seinen Abstand nach unten.
    window.history.pushState({ start: true }, "");
    await tick();
  });

  it("legt pro Ebene einen Eintrag an und schliesst bei Zurueck nur die oberste", async () => {
    const unten = vi.fn();
    const oben = vi.fn();

    oeffneEbene("unten", unten);
    oeffneEbene("oben", oben);
    expect(marker()).toBe("oben");

    window.history.back();
    await warteAufMarke("unten");

    expect(oben).toHaveBeenCalledTimes(1);
    expect(unten).not.toHaveBeenCalled();
  });

  it("schliesst die letzte Ebene, statt die Seite zu verlassen", async () => {
    const close = vi.fn();

    oeffneEbene("meldungen", close);
    window.history.back();
    await warteAufMarke(undefined);

    expect(close).toHaveBeenCalledTimes(1);
    expect((window.history.state as { start?: boolean } | null)?.start).toBe(true);
  });

  it("baut den Eintrag beim Schliessen per UI wieder ab", async () => {
    const close = vi.fn();
    oeffneEbene("tarife", close);

    schliesseEbene("tarife", close);
    await warteAufMarke(undefined);

    // Kein toter Eintrag: der naechste Zurueck-Tipp verlaesst sofort die Seite.
    expect((window.history.state as { start?: boolean } | null)?.start).toBe(true);
    expect(close).not.toHaveBeenCalled();
  });

  it("baut mehrere gleichzeitig geschlossene Ebenen mit EINEM Schritt ab", async () => {
    const a = vi.fn();
    const b = vi.fn();
    oeffneEbene("detail", a);
    oeffneEbene("meldungen", b);

    schliesseEbene("detail", a);
    schliesseEbene("meldungen", b);
    await warteAufMarke(undefined);

    expect((window.history.state as { start?: boolean } | null)?.start).toBe(true);
    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
  });

  it("legt beim schnellen Auf/Zu derselben Ebene keinen zweiten Eintrag an", async () => {
    const erst = vi.fn();
    const dann = vi.fn();
    oeffneEbene("ring", erst);
    schliesseEbene("ring", erst);
    oeffneEbene("ring", dann);
    await tick();

    expect(marker()).toBe("ring");

    window.history.back();
    await warteAufMarke(undefined);

    expect(dann).toHaveBeenCalledTimes(1);
    expect(erst).not.toHaveBeenCalled();
  });

  it("raeumt eine Ebene ab, die unter einer offenen geschlossen wurde", async () => {
    const detail = vi.fn();
    const tarife = vi.fn();
    oeffneEbene("detail", detail);
    oeffneEbene("tarife", tarife);

    // Detail zu, Tarife bleiben offen: der Eintrag liegt in der Mitte und
    // laesst sich nicht einzeln entfernen.
    schliesseEbene("detail", detail);
    await tick();
    expect(marker()).toBe("tarife");

    window.history.back();
    await warteAufMarke(undefined);

    expect(tarife).toHaveBeenCalledTimes(1);
    // Der tote Eintrag des Details wird gleich mit abgebaut.
    expect(detail).not.toHaveBeenCalled();
  });

  it("schiebt eine waehrend des Abbaus geoeffnete Ebene erst nach dem Sprung", async () => {
    /*
      Popup-Pick: das Popup schliesst (Eintrag wird abgebaut) und im selben Zug
      geht die Ergebnisliste auf. Der Push darf nicht VOR dem Sprung passieren,
      sonst landet der Sprung auf dem neuen Eintrag und der Verlauf passt nicht
      mehr zu den offenen Ebenen.
    */
    const popup = vi.fn();
    const liste = vi.fn();
    oeffneEbene("popup", popup);
    schliesseEbene("popup", popup);
    oeffneEbene("ergebnisse", liste);

    await warteAufMarke("ergebnisse");

    // Genau ein Schritt zurueck schliesst die Liste.
    window.history.back();
    await warteAufMarke(undefined);

    expect(liste).toHaveBeenCalledTimes(1);
    expect(popup).not.toHaveBeenCalled();
  });

  it("laesst den Verlauf nach einer echten Navigation in Ruhe", async () => {
    const close = vi.fn();
    oeffneEbene("begleiter", close);

    // Next schiebt beim Seitenwechsel einen eigenen Eintrag (ohne unseren Marker).
    window.history.pushState({ __NA: true }, "");
    await tick();

    schliesseEbene("begleiter", close);
    await tick();

    // Kein `history.go`: der Wechsel zur Landing Page darf nicht zurueckgehen.
    expect((window.history.state as { __NA?: boolean } | null)?.__NA).toBe(true);
    expect(close).not.toHaveBeenCalled();
  });
});
