import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import type { ComponentProps } from "react";
import type { Locale } from "@/i18n/config";
import { AppShell } from "../AppShell";
import { withI18n } from "@/i18n/testing";
import { writeJourneyLog } from "@/lib/journeyStorage";

type ShellProps = ComponentProps<typeof AppShell>;

/**
 * Standard-Props fuer alle Tests: nur was der einzelne Test braucht, wird
 * ueberschrieben. Vorher stand derselbe Block in jedem Test (Aufraeumen 16.12.).
 */
function renderShell(props: Partial<ShellProps> = {}, locale: Locale = "de") {
  return render(
    withI18n(
      <AppShell
      companionOpen={false}
      onCompanionToggle={() => {}}
        messagesOpen={false}
        onMessagesToggle={() => {}}
        layer="standard"
        onLayerChange={() => {}}
        searchMode="mask"
        onSearchModeChange={() => {}}
        nearbyOnStart
        onNearbyOnStartChange={() => {}}
        map={<div />}
        bearing={0}
        mapViewMode="north"
        onMapViewModeToggle={() => {}}
        onZoomIn={() => {}}
        onZoomOut={() => {}}
        onLocate={() => {}}
        {...props}
      >
        Panel
      </AppShell>,
      locale,
    ),
  );
}

describe("AppShell", () => {
  test("Marke und Meldungen-Eintrag sind sichtbar, die Karte liegt dahinter", () => {
    renderShell({ map: <div data-testid="map" /> });

    expect(screen.getByTestId("brand")).toHaveTextContent("fahrplan·südtirol");
    // Kein Burgermenü mehr: der einzige Eintrag steht direkt in der Kopfzeile.
    expect(screen.queryByRole("button", { name: "Menü" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Meldungen" })).toBeInTheDocument();
    expect(screen.getByTestId("map")).toBeInTheDocument();
  });

  test("der Titel fuehrt auf die Auskunft, nicht zur Landing Page", () => {
    /*
      In der App soll der Titel immer nur zum Fahrplan fuehren. Vorher zeigte er
      auf `/<locale>/landing` — der Tipp verliess damit die App (Wunsch 13.12.).
    */
    renderShell();

    expect(screen.getByTestId("brand")).toHaveAttribute("href", "/de/fahrplan");
  });

  test("„Zum Inhalt springen“ setzt den Fokus in den Inhalt, nicht auf <main>", async () => {
    /*
      Fokus auf dem nackten <main> ließ Screenreader nur „main“ („mein“) sagen
      und dann verstummen. Der Sprung soll beim ersten sinnvollen Ziel landen.
    */
    renderShell();
    await userEvent.click(screen.getByRole("link", { name: "Zum Inhalt springen" }));

    const main = document.getElementById("main-content");
    const aktiv = document.activeElement as HTMLElement | null;
    expect(main).not.toBeNull();
    expect(aktiv).not.toBeNull();
    expect(aktiv).not.toBe(main);
    expect(main).toContainElement(aktiv);
  });

  test("der Eintrag meldet, ob die Meldungen offen sind", async () => {
    const onMessagesToggle = vi.fn();
    renderShell({ messagesOpen: true, onMessagesToggle, layer: "satellite" });

    const button = screen.getByRole("button", { name: "Meldungen" });
    expect(button).toHaveAttribute("aria-expanded", "true");

    await userEvent.click(button);
    expect(onMessagesToggle).toHaveBeenCalledOnce();
  });

  test("In der Naehe beim Start waehlbar", async () => {
    const onNearbyOnStartChange = vi.fn();
    renderShell({ nearbyOnStart: true, onNearbyOnStartChange });

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /In der Nähe beim Start/ }));
    /*
      Die Antworten heissen „An"/„Aus" wie beim Push-Schalter (Wunsch 21.12.),
      nicht mehr „Beim Start anzeigen"/„ausblenden".
    */
    expect(screen.getByRole("menuitemradio", { name: "An" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Aus" }));
    expect(onNearbyOnStartChange).toHaveBeenCalledWith(false);
  });

  test("Fahrzeuge waehlbar, Zustand im Speicher", async () => {
    window.localStorage.clear();
    renderShell();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    // Wert steht wie bei den anderen Punkten rechts, die Wahl liegt eine Ebene tiefer.
    await userEvent.click(screen.getByRole("menuitem", { name: /Fahrzeuge/ }));
    const anzeigen = screen.getByRole("menuitemradio", { name: "Anzeigen" });
    expect(anzeigen).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("menuitemradio", { name: "Nicht anzeigen" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    await userEvent.click(anzeigen);
    expect(window.localStorage.getItem("fahrplan:vehicles")).toBe("1");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  test("der Einstellungen-Knopf schliesst das Menue beim zweiten Tipp", async () => {
    /*
      Gemeldet 08.12.: Der Pointerdown daneben schloss das Menue, der Klick
      desselben Tipps oeffnete es sofort wieder — der Knopf liess sich nicht
      zuklappen.
    */
    renderShell();

    const knopf = screen.getByRole("button", { name: "Einstellungen" });
    await userEvent.click(knopf);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await userEvent.click(knopf);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    // Und ein dritter Tipp oeffnet wieder.
    await userEvent.click(knopf);
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  test("offenes Menue blendet den Inhalt unter der Kopfzeile aus", async () => {
    /*
      Wunsch 18.12.: Kopfzeile bleibt scharf, alles darunter tritt geblurrt
      zurueck — und nimmt keine Tipps mehr an, damit ein Tipp daneben nur das
      Menue schliesst.
    */
    const { container } = renderShell({ map: <div data-testid="map" /> });
    const inhalt = container.querySelector("[data-testid='map']")?.closest("[data-menu-blur]");
    expect(inhalt).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));

    const geblurrt = container.querySelector("[data-menu-blur='1']");
    expect(geblurrt).not.toBeNull();
    expect(geblurrt).toHaveClass("blur-[3px]");
    expect(geblurrt).toHaveClass("pointer-events-none");
    // Die Kopfzeile mit dem Menue liegt ausserhalb und bleibt scharf.
    expect(geblurrt?.contains(screen.getByRole("menu"))).toBe(false);
    expect(geblurrt?.contains(screen.getByTestId("brand"))).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    expect(container.querySelector("[data-menu-blur]")).toBeNull();
  });

  test("auch aus einer Unterebene schliesst der Knopf ganz", async () => {
    renderShell();

    const knopf = screen.getByRole("button", { name: "Einstellungen" });
    await userEvent.click(knopf);
    // Uebersicht zeigt den Sprachnamen ausgeschrieben, nicht das Kuerzel „DE".
    expect(screen.getByRole("menuitem", { name: /Sprache\s*Deutsch/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("menuitem", { name: /Sprache/ }));
    expect(screen.getByRole("menuitem", { name: "Deutsch" })).toBeInTheDocument();

    await userEvent.click(knopf);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  test("Sprachmenue fuehrt auf die Auskunft der jeweiligen Sprache", async () => {
    /*
      Vorher gab es in der App ueberhaupt keinen Sprachumschalter — wer auf
      /it/orari landete, musste zurueck auf die Landing Page (gemessen 07.12.).
    */
    const { container } = renderShell();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Sprache/ }));

    const links = [...container.querySelectorAll('a[hrefLang]')].map((a) => ({
      lang: a.getAttribute("hrefLang"),
      href: a.getAttribute("href"),
    }));
    expect(links).toEqual([
      { lang: "de", href: "/de/fahrplan" },
      { lang: "it", href: "/it/orari" },
      { lang: "en", href: "/en/timetable" },
    ]);
  });

  test("Schriftgroesse waehlbar und gespeichert", async () => {
    window.localStorage.clear();
    delete document.documentElement.dataset.textSize;
    renderShell();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Schriftgröße/ }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: /Groß/ }));

    expect(window.localStorage.getItem("fahrplan:text-size")).toBe("large");
    expect(document.documentElement.dataset.textSize).toBe("large");
  });

  test("Schriftgroesse bleibt nach erneutem Oeffnen markiert", async () => {
    window.localStorage.clear();
    delete document.documentElement.dataset.textSize;
    renderShell();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Schriftgröße/ }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: /Groß/ }));

    // Erneut oeffnen: die Uebersicht zeigt den neuen Wert, das Radio ist gesetzt.
    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    expect(screen.getByRole("menuitem", { name: /Schriftgröße/ })).toHaveTextContent("Groß");
    await userEvent.click(screen.getByRole("menuitem", { name: /Schriftgröße/ }));
    expect(screen.getByRole("menuitemradio", { name: /Groß/ })).toHaveAttribute("aria-checked", "true");
  });

  test("Schriftgroesse faellt bei gesperrtem Speicher nicht aus", async () => {
    /*
      Privater Modus: localStorage wirft (SecurityError). Die Einstellung darf
      dann nicht abstuerzen und muss in dieser Sitzung trotzdem wirken
      (Review 14.12.).
    */
    vi.spyOn(Storage.prototype, "getItem").mockImplementation((key: string) => {
      if (key === "fahrplan:text-size") throw new Error("blocked");
      return null;
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    try {
      delete document.documentElement.dataset.textSize;
      renderShell();
      expect(document.documentElement.dataset.textSize).toBe("normal");

      await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
      await userEvent.click(screen.getByRole("menuitem", { name: /Schriftgröße/ }));
      await userEvent.click(screen.getByRole("menuitemradio", { name: /Groß/ }));
      expect(document.documentElement.dataset.textSize).toBe("large");
    } finally {
      vi.restoreAllMocks();
    }
  });

  test("Fahrzeuge-Zeile spricht Englisch", async () => {
    window.localStorage.clear();
    renderShell({}, "en");

    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Vehicles/ }));
    /*
      Den Zustand zeigt nur der Haken (`aria-checked`). Ein „On"/„Off" als
      Kaestchen war doppelt (Wunsch 12.11.); seit 16.12. steht der Wert wie bei
      den anderen Punkten als Text rechts.
    */
    expect(screen.getByRole("menuitemradio", { name: "Hide" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Show" }));
    expect(window.localStorage.getItem("fahrplan:vehicles")).toBe("1");
  });

  test("Schnellwahl in den Einstellungen umschaltbar", async () => {
    const onSearchModeChange = vi.fn();
    renderShell({ onSearchModeChange });

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    const suche = screen.getByRole("menuitem", { name: /Suche/ });
    // Der Eintrag „Suche“ traegt die Lupe.
    expect(suche.querySelector('svg path[d^="m21 21-4.34-4.34"]')).not.toBeNull();
    await userEvent.click(suche);

    const schnellwahl = screen.getByRole("menuitemradio", { name: "Schnellwahl" });
    expect(schnellwahl).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("menuitemradio", { name: "Suchmaske" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    await userEvent.click(schnellwahl);
    expect(onSearchModeChange).toHaveBeenCalledWith("ring");
  });

  test("Kartenbedienung klappt auf, zoomt, ortet und schaltet den Kartenmodus", async () => {
    const onZoomIn = vi.fn();
    const onZoomOut = vi.fn();
    const onMapViewModeToggle = vi.fn();
    const onLocate = vi.fn();
    renderShell({
      onZoomIn,
      onZoomOut,
      onMapViewModeToggle,
      onLocate,
      bearing: 35,
    });

    const nav = screen.getByTestId("map-nav");
    expect(nav).toBeInTheDocument();
    expect(nav).not.toHaveAttribute("data-bottom-sheet-visible");

    // Anfangs nur der Schalter; die Knoepfe erscheinen erst nach dem Aufklappen.
    const schalter = screen.getByRole("button", {
      name: "Kartenbedienung einblenden",
    });
    expect(schalter).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Hineinzoomen" })).not.toBeInTheDocument();

    await userEvent.click(schalter);
    expect(
      screen.getByRole("button", { name: "Kartenbedienung ausblenden" }),
    ).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("button", { name: "Hineinzoomen" }));
    await userEvent.click(screen.getByRole("button", { name: "Herauszoomen" }));
    /*
      Der Modus-Knopf bietet im Modus „Norden oben" das Umschalten auf den
      Kurs-Modus an; die Nadel darin zeigt, wo Norden liegt (hier 35° gedreht).
    */
    const modusKnopf = screen.getByRole("button", {
      name: "Mit dem Gerätekurs drehen",
    });
    expect(modusKnopf).toHaveAttribute("aria-pressed", "false");
    expect(modusKnopf.querySelector("svg")).toHaveStyle({
      transform: "rotate(-35deg)",
    });
    await userEvent.click(modusKnopf);
    await userEvent.click(screen.getByRole("button", { name: "Standort ermitteln" }));

    expect(onZoomIn).toHaveBeenCalledOnce();
    expect(onZoomOut).toHaveBeenCalledOnce();
    expect(onMapViewModeToggle).toHaveBeenCalledOnce();
    expect(onLocate).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole("button", { name: "Kartenbedienung ausblenden" }));
    expect(screen.queryByRole("button", { name: "Hineinzoomen" })).not.toBeInTheDocument();
  });

  test("im Kurs-Modus bietet der Knopf Norden an und ist gedrueckt", async () => {
    renderShell({ mapViewMode: "heading", bearing: 20 });

    await userEvent.click(
      screen.getByRole("button", { name: "Kartenbedienung einblenden" }),
    );
    const modusKnopf = screen.getByRole("button", { name: "Nach Norden ausrichten" });
    expect(modusKnopf).toHaveAttribute("aria-pressed", "true");
    expect(modusKnopf.querySelector("svg")).toHaveStyle({
      transform: "rotate(-20deg)",
    });
  });

  test("Aufklappen der Kartenbedienung meldet den neuen Zustand", async () => {
    /*
      Der Aufrufer klappt beim Aufklappen die Suchmasken ein (Wunsch 21.12.).
    */
    const onNavOpenChange = vi.fn();
    renderShell({ onNavOpenChange });

    await userEvent.click(
      screen.getByRole("button", { name: "Kartenbedienung einblenden" }),
    );
    expect(onNavOpenChange).toHaveBeenLastCalledWith(true);

    await userEvent.click(
      screen.getByRole("button", { name: "Kartenbedienung ausblenden" }),
    );
    expect(onNavOpenChange).toHaveBeenLastCalledWith(false);
  });

  test("Kartenbedienung weicht mobil dem unteren Sheet, bleibt aber auf dem Desktop", async () => {
    renderShell({ bottomSheetVisible: true });

    const nav = screen.getByTestId("map-nav");
    expect(nav).toHaveAttribute("data-bottom-sheet-visible", "1");
    /*
      `hidden md:flex`: auf schmalen Bildschirmen weg, sobald ein Sheet unten
      steht; ab `md` (Desktop) trotzdem sichtbar.
    */
    expect(nav).toHaveClass("hidden");
    expect(nav).toHaveClass("md:flex");
    expect(nav).not.toHaveClass("flex");
  });

  test("Kartenbedienung spricht Englisch", async () => {
    renderShell({}, "en");

    await userEvent.click(screen.getByRole("button", { name: "Show map controls" }));
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeInTheDocument();
    // Kartenmodus: im Modus "north" bietet der Knopf den Kurs-Modus an.
    expect(
      screen.getByRole("button", { name: "Rotate with device heading" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Find my location" })).toBeInTheDocument();
  });

  test("Fahrtenbuch im Einstellungsmenue: leerer Zustand, Dialog und Fokus zurueck", async () => {
    window.localStorage.clear();
    renderShell();

    const trigger = screen.getByRole("button", { name: "Einstellungen" });
    await userEvent.click(trigger);
    const eintrag = screen.getByRole("menuitem", { name: /Fahrtenbuch/ });
    expect(eintrag).toHaveTextContent("Noch leer");
    expect(eintrag).toHaveAttribute("aria-haspopup", "dialog");
    // Menuepunkt traegt das Buch-Symbol.
    expect(eintrag.querySelector('svg path[d^="M4 19.5"]')).not.toBeNull();

    const layer = document.querySelector("[data-search-layer]");
    expect(layer).not.toHaveAttribute("hidden");
    await userEvent.click(eintrag);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    const dialog = screen.getByRole("dialog", { name: "Fahrtenbuch" });
    expect(dialog).toHaveTextContent("Noch keine Fahrt eingetragen");
    // Suchmaske und alle anderen Sheets im Hintergrund weichen dem Fahrtenbuch.
    expect(layer).toHaveAttribute("hidden");

    await userEvent.keyboard("{Escape}");
    // Das Blatt bleibt fuer die Austrittsanimation kurz im Baum (SheetStage).
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Fahrtenbuch" })).not.toBeInTheDocument(),
    );
    expect(layer).not.toHaveAttribute("hidden");
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  test("Fahrtenbuch 'Jetzt planen' schliesst den Dialog und meldet Planen", async () => {
    window.localStorage.clear();
    const onPlanJourney = vi.fn();
    renderShell({ onPlanJourney });

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Fahrtenbuch/ }));
    await userEvent.click(screen.getByRole("button", { name: "Jetzt planen" }));

    expect(onPlanJourney).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Fahrtenbuch" })).not.toBeInTheDocument(),
    );
  });

  test("Fahrtenbuch zeigt die Anzahl in der Uebersicht", async () => {
    window.localStorage.clear();
    writeJourneyLog({
      version: 1,
      totalTrips: 3,
      entries: [],
      days: ["2026-12-19"],
      lines: ["201"],
      kinds: ["bus"],
      hasTransfer: false,
      badges: ["trips", "bus"],
      lastUnlocked: null,
    });
    try {
      renderShell();

      await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
      const eintrag = screen.getByRole("menuitem", { name: /Fahrtenbuch/ });
      expect(eintrag).toHaveTextContent("3 Fahrten");

      await userEvent.click(eintrag);
      expect(screen.getByTestId("journey-stat-trips")).toHaveTextContent("3");
      expect(screen.getByRole("dialog", { name: "Fahrtenbuch" })).toBeInTheDocument();
    } finally {
      window.localStorage.clear();
    }
  });
});
