import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { useState, type ComponentProps } from "react";
import type { Locale } from "@/i18n/config";
import { AppShell } from "../AppShell";
import type { SettingsSection, SettingsSheetNav } from "../SettingsSheet";
import { withI18n } from "@/i18n/testing";
import { emptyCounts } from "@/domain/journeyLog";
import { writeJourneyLog } from "@/lib/journeyStorage";

type ShellProps = ComponentProps<typeof AppShell>;

/**
 * Offen und Unterseite liegen in der App (`TimetableApp`), nicht in der Shell.
 * Der Test spannt dieselbe Ebene auf: Zahnrad oeffnet/schliesst, X schliesst
 * ganz, eine Auswahl bleibt stehen.
 */
function ShellHarness({
  props,
  children,
}: {
  props: Partial<ShellProps>;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<SettingsSection>(null);
  const settings: SettingsSheetNav = {
    open,
    section,
    setSection,
    toggle: () =>
      setOpen((offen) => {
        if (offen) setSection(null);
        return !offen;
      }),
    close: () => {
      setOpen(false);
      setSection(null);
    },
  };

  return (
    <AppShell
      companionOpen={false}
      onCompanionToggle={() => {}}
      messagesOpen={false}
      onMessagesToggle={() => {}}
      settings={settings}
      layer="standard"
      onLayerChange={() => {}}
      searchMode="mask"
      onSearchModeChange={() => {}}
      nearbyOnStart
      onNearbyOnStartChange={() => {}}
      map={<div />}
      {...props}
    >
      {children}
    </AppShell>
  );
}

/**
 * Standard-Props fuer alle Tests: nur was der einzelne Test braucht, wird
 * ueberschrieben. Vorher stand derselbe Block in jedem Test (Aufraeumen 16.12.).
 */
function renderShell(
  props: Partial<ShellProps> = {},
  locale: Locale = "de",
  children: React.ReactNode = "Panel",
) {
  return render(
    withI18n(
      <ShellHarness props={props}>
        {children}
      </ShellHarness>,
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
      auf `/<locale>/landing` — der Tipp verliess damit die App.
    */
    renderShell();

    expect(screen.getByTestId("brand")).toHaveAttribute("href", "/de/fahrplan");
  });

  test("„Zum Inhalt springen“ setzt den Fokus in den Inhalt, nicht auf <main>", async () => {
    /*
      Fokus auf dem nackten <main> ließ Screenreader nur „main“ („mein“) sagen
      und dann verstummen. Der Sprung soll beim ersten sinnvollen Ziel landen.
    */
    renderShell({}, "de", <input name="from-stop" aria-label="Start" />);
    await userEvent.click(screen.getByRole("link", { name: "Zum Inhalt springen" }));

    const main = document.getElementById("main-content");
    const aktiv = document.activeElement as HTMLElement | null;
    expect(main).not.toBeNull();
    expect(aktiv).not.toBeNull();
    expect(aktiv).not.toBe(main);
    expect(main).toContainElement(aktiv);
    expect(aktiv).toHaveAccessibleName("Start");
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
    await userEvent.click(screen.getByRole("button", { name: /In der Nähe beim Start/ }));
    /*
      Die Antworten heissen „An"/„Aus" wie beim Push-Schalter,
      nicht mehr „Beim Start anzeigen"/„ausblenden".
    */
    expect(screen.getByRole("button", { name: "An" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: "Aus" }));
    expect(onNearbyOnStartChange).toHaveBeenCalledWith(false);
  });

  test("Fahrzeuge waehlbar, Zustand im Speicher", async () => {
    window.localStorage.clear();
    renderShell();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    // Wert steht wie bei den anderen Punkten rechts, die Wahl liegt eine Ebene tiefer.
    await userEvent.click(screen.getByRole("button", { name: /Fahrzeuge/ }));
    const anzeigen = screen.getByRole("button", { name: "Anzeigen" });
    expect(anzeigen).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Nicht anzeigen" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await userEvent.click(anzeigen);
    expect(window.localStorage.getItem("fahrplan:vehicles")).toBe("1");
    // Die Auswahl bleibt stehen: das Sheet schliesst nur das X.
    expect(screen.getByRole("dialog", { name: "Einstellungen" })).toBeInTheDocument();
    expect(anzeigen).toHaveAttribute("aria-pressed", "true");
  });

  test("der Einstellungen-Knopf oeffnet und schliesst das Sheet", async () => {
    /*
      Der Knopf ist ein Umschalter: er oeffnet das Sheet und schliesst es beim
      zweiten Tipp wieder — das X ist nicht der einzige Weg.
    */
    renderShell();

    const knopf = screen.getByRole("button", { name: "Einstellungen" });
    const inhalt = document.querySelector("[data-search-layer]");
    expect(inhalt).not.toHaveAttribute("hidden");

    await userEvent.click(knopf);
    expect(screen.getByRole("dialog", { name: "Einstellungen" })).toBeInTheDocument();
    expect(knopf).toHaveAttribute("aria-expanded", "true");
    // Wie bei Meldungen und Fahrtenbuch: die Suchmaske im Hintergrund weicht.
    expect(inhalt).toHaveAttribute("hidden");

    await userEvent.click(knopf);
    // Das Blatt bleibt fuer die Austrittsanimation kurz im Baum (SheetStage).
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Einstellungen" }),
      ).not.toBeInTheDocument(),
    );
    expect(knopf).toHaveAttribute("aria-expanded", "false");
    expect(inhalt).not.toHaveAttribute("hidden");
    // Und ein dritter Tipp oeffnet wieder.
    await userEvent.click(knopf);
    expect(screen.getByRole("dialog", { name: "Einstellungen" })).toBeInTheDocument();
  });

  test("das Sheet oeffnet ueber der Karte, ohne den Inhalt zu blurren", async () => {
    /*
      Vorher trat die ganze Flaeche unter dem Menue geblurrt zurueck. Jetzt ist
      das Sheet eine eigene Ebene wie Meldungen und Fahrtenbuch; die Karte
      bleibt im DOM und sichtbar.
    */
    const { container } = renderShell({ map: <div data-testid="map" /> });
    expect(container.querySelector("[data-menu-blur]")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));

    expect(screen.getByRole("dialog", { name: "Einstellungen" })).toBeInTheDocument();
    expect(screen.getByTestId("map")).toBeInTheDocument();
    expect(container.querySelector("[data-menu-blur]")).toBeNull();
  });

  test("auch aus einer Unterebene schliesst der Knopf ganz", async () => {
    renderShell();

    const knopf = screen.getByRole("button", { name: "Einstellungen" });
    await userEvent.click(knopf);
    // Uebersicht zeigt den Sprachnamen ausgeschrieben, nicht das Kuerzel „DE".
    expect(screen.getByRole("button", { name: /Sprache\s*Deutsch/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Sprache/ }));
    expect(screen.getByRole("link", { name: "Deutsch" })).toBeInTheDocument();

    await userEvent.click(knopf);
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Einstellungen" }),
      ).not.toBeInTheDocument(),
    );

    // Naechstes Oeffnen beginnt wieder in der Uebersicht, nicht in der Sprache.
    await userEvent.click(knopf);
    expect(screen.getByRole("button", { name: /Sprache/ })).toBeInTheDocument();
  });

  test("Sprachmenue fuehrt auf die Auskunft der jeweiligen Sprache", async () => {
    /*
      Vorher gab es in der App ueberhaupt keinen Sprachumschalter — wer auf
      /it/orari landete, musste zurueck auf die Landing Page.
    */
    const { container } = renderShell();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    await userEvent.click(screen.getByRole("button", { name: /Sprache/ }));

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
    await userEvent.click(screen.getByRole("button", { name: /Schriftgröße/ }));
    await userEvent.click(screen.getByRole("button", { name: /Groß/ }));

    expect(window.localStorage.getItem("fahrplan:text-size")).toBe("large");
    expect(document.documentElement.dataset.textSize).toBe("large");
  });

  test("Schriftgroesse bleibt nach erneutem Oeffnen markiert", async () => {
    window.localStorage.clear();
    delete document.documentElement.dataset.textSize;
    renderShell();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    await userEvent.click(screen.getByRole("button", { name: /Schriftgröße/ }));
    await userEvent.click(screen.getByRole("button", { name: /Groß/ }));
    // Auswahl bleibt stehen; das X schliesst erst.
    expect(screen.getByRole("button", { name: /Groß/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: "Einstellungen schließen" }));

    // Erneut oeffnen: die Uebersicht zeigt den neuen Wert, die Wahl ist gesetzt.
    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    expect(screen.getByRole("button", { name: /Schriftgröße/ })).toHaveTextContent("Groß");
    await userEvent.click(screen.getByRole("button", { name: /Schriftgröße/ }));
    expect(screen.getByRole("button", { name: /Groß/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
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
      await userEvent.click(screen.getByRole("button", { name: /Schriftgröße/ }));
      await userEvent.click(screen.getByRole("button", { name: /Groß/ }));
      expect(document.documentElement.dataset.textSize).toBe("large");
    } finally {
      vi.restoreAllMocks();
    }
  });

  test("„Über diese App“ ist ein Link zur Landing Page in einem neuen Tab", async () => {
    /*
      Der einzige Eintrag in den Einstellungen, der die App verlaesst. Neuer
      Tab, damit die laufende Suche stehen bleibt; `browse` haelt die Landing
      Page auch im App-Fenster stehen.
    */
    renderShell();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    const eintrag = screen.getByRole("link", {
      name: "Über diese App (öffnet in neuem Tab)",
    });

    // Echtes <a>: ein <button> koennte kein neues Fenster oeffnen.
    expect(eintrag.tagName).toBe("A");
    expect(eintrag).toHaveAttribute("href", "/de/landing?browse=1");
    expect(eintrag).toHaveAttribute("target", "_blank");
    expect(eintrag.getAttribute("rel")).toContain("noopener");
    expect(eintrag.querySelector('svg path[d^="M15 3h6v6"]')).not.toBeNull();
  });

  test("Fahrzeuge-Zeile spricht Englisch", async () => {
    window.localStorage.clear();
    renderShell({}, "en");

    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    await userEvent.click(screen.getByRole("button", { name: /Vehicles/ }));
    /*
      Den Zustand zeigt der gedrueckte Knopf (`aria-pressed`). Ein „On"/„Off"
      als Kaestchen war doppelt; seit 16.12. steht der Wert wie bei den anderen
      Punkten als Text rechts.
    */
    expect(screen.getByRole("button", { name: "Hide" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(window.localStorage.getItem("fahrplan:vehicles")).toBe("1");
  });

  test("Schnellwahl in den Einstellungen umschaltbar", async () => {
    const onSearchModeChange = vi.fn();
    renderShell({ onSearchModeChange });

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    const suche = screen.getByRole("button", { name: /Suche/ });
    // Der Eintrag „Suche“ traegt die Lupe.
    expect(suche.querySelector('svg path[d^="m21 21-4.34-4.34"]')).not.toBeNull();
    await userEvent.click(suche);

    const schnellwahl = screen.getByRole("button", { name: "Schnellwahl" });
    expect(schnellwahl).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Suchmaske" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await userEvent.click(schnellwahl);
    expect(onSearchModeChange).toHaveBeenCalledWith("ring");
  });

  test("Fahrtenbuch im Einstellungsmenue: leerer Zustand, Dialog und Fokus zurueck", async () => {
    window.localStorage.clear();
    renderShell();

    const trigger = screen.getByRole("button", { name: "Einstellungen" });
    await userEvent.click(trigger);
    const eintrag = screen.getByRole("button", { name: /Fahrtenbuch/ });
    expect(eintrag).toHaveTextContent("Noch leer");
    expect(eintrag).toHaveAttribute("aria-haspopup", "dialog");
    // Eintrag traegt das Buch-Symbol.
    expect(eintrag.querySelector('svg path[d^="M4 19.5"]')).not.toBeNull();

    const layer = document.querySelector("[data-search-layer]");
    // Schon die Einstellungen blenden die Suchmaske aus.
    expect(layer).toHaveAttribute("hidden");
    await userEvent.click(eintrag);
    // Das Einstellungs-Sheet weicht dem Fahrtenbuch (Austrittsanimation).
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Einstellungen" }),
      ).not.toBeInTheDocument(),
    );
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
    await userEvent.click(screen.getByRole("button", { name: /Fahrtenbuch/ }));
    await userEvent.click(screen.getByRole("button", { name: "Jetzt planen" }));

    expect(onPlanJourney).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Fahrtenbuch" })).not.toBeInTheDocument(),
    );
  });

  test("Fahrtenbuch zeigt die Anzahl in der Uebersicht", async () => {
    window.localStorage.clear();
    writeJourneyLog({
      version: 2,
      totalTrips: 3,
      entries: [],
      days: ["2026-12-19"],
      lines: ["201"],
      kinds: ["bus"],
      counts: { ...emptyCounts(), bus: 1 },
      badges: ["trips", "bus"],
      lastUnlocked: null,
    });
    try {
      renderShell();

      await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
      const eintrag = screen.getByRole("button", { name: /Fahrtenbuch/ });
      expect(eintrag).toHaveTextContent("3 Fahrten");

      await userEvent.click(eintrag);
      expect(screen.getByTestId("journey-stat-trips")).toHaveTextContent("3");
      expect(screen.getByRole("dialog", { name: "Fahrtenbuch" })).toBeInTheDocument();
    } finally {
      window.localStorage.clear();
    }
  });
});
