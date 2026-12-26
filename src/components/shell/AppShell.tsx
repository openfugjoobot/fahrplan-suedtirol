"use client";

import { SettingsSheet, type SettingsSheetNav, type SettingsSheetState } from "./SettingsSheet";
import { TopBar } from "./TopBar";
import { useCallback, useEffect, useState } from "react";
import {
  currentMessagePushState,
  disableMessagePush,
  enableMessagePush,
  messagePushLastError,
  type MessagePushState,
} from "@/lib/messagePush";
import { useLocale, useT } from "@/i18n/provider";
import type { Locale } from "@/i18n/config";
import {
  InstallBar,
  ServiceWorkerRegistrar,
} from "@/components/pwa/InstallPrompt";
import { THEME_KEY, type ThemeChoice } from "@/components/shell/theme";
import {
  TEXT_SIZE_KEY,
  applyTextSize,
  isTextSize,
  writeTextSize,
  type TextSize,
} from "@/components/shell/textSize";
import { STORAGE_KEYS, getStoredItem, setStoredItem } from "@/lib/storageKeys";
import { useJourneyLog } from "@/hooks/useJourneyLog";
import { useBackLayer } from "@/hooks/useBackLayer";
import { JourneyBookDialog } from "@/components/journey/JourneyBookDialog";
import { SheetStage } from "@/components/ui/useSheetPresence";
import type { Layer } from "@/components/map/mapLayer";
import type { SearchMode } from "@/components/search/searchMode";

/**
 * „Zum Inhalt springen": nicht das leere <main> fokussieren — Screenreader
 * sagen dann nur „main" (hoert sich wie „mein" an) und sonst nichts. Statt
 * dessen das erste sinnvolle Ziel im Inhalt: das Startfeld, sonst die erste
 * Ueberschrift, sonst das erste bedienbare Element.
 */
function inhaltFokussieren(): void {
  if (typeof document === "undefined") return;
  const main = document.getElementById("main-content");
  if (!main) return;

  const sichtbar = (el: HTMLElement): boolean => {
    if (el.closest("[inert], [hidden], [aria-hidden='true']")) return false;
    if (el.hasAttribute("disabled")) return false;
    /*
      Nicht nur das Element selbst: `hidden`/`invisible` sitzen oft an einem
      Elternteil (Sheets, Suchmaske). `getClientRects` waere im jsdom-Leerlauf
      immer leer, deshalb reicht der Stil der Vorfahren.
    */
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const stil = window.getComputedStyle(node);
      if (stil.display === "none" || stil.visibility === "hidden") return false;
    }
    return true;
  };
  const waehle = (auswahl: string): HTMLElement | undefined =>
    Array.from(main.querySelectorAll<HTMLElement>(auswahl)).find(sichtbar);

  const ziel =
    waehle('input[name="from-stop"]') ??
    waehle("h1, h2, h3, h4, h5, h6") ??
    waehle("a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])");

  if (!ziel) {
    main.focus();
    return;
  }
  /* Ueberschriften sind nicht fokussierbar; fuer den Sprung kurz machen. */
  if (/^H[1-6]$/.test(ziel.tagName) && !ziel.hasAttribute("tabindex")) {
    ziel.setAttribute("tabindex", "-1");
    ziel.addEventListener(
      "blur",
      () => ziel.removeAttribute("tabindex"),
      { once: true },
    );
  }
  ziel.focus({ preventScroll: true });
  if (typeof ziel.scrollIntoView === "function") {
    ziel.scrollIntoView({ block: "start" });
  }
}

/**
 * Drei Zustaende: System (Voreinstellung), Hell, Dunkel. Geschaltet wird ueber
 * `data-theme` am <html>, damit auch die Karte und alle Sheets mitgehen.
 */
/** Schalter für die Fahrzeugpositionen auf der Karte (ADR 0003: `fahrplan:*`). */
export const VEHICLES_KEY = STORAGE_KEYS.vehicles;
/**
 * Meldung an den Rest der App. `storage` feuert im selben Tab nicht, und den
 * Zustand durch drei Komponenten zu reichen hieße drei Wahrheiten.
 */
export const VEHICLES_CHANGE_EVENT = "fahrplan:vehicles-changed";

/** Medienabfrage gibt es nicht ueberall (Tests laufen in jsdom ohne sie). */
function themeMedia(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function")
    return null;
  return window.matchMedia("(prefers-color-scheme: dark)");
}

/** Ist der dunkle Satz aktiv? (Auch bei "System" entscheidet das Geraet.) */
function themeIsDark(choice: ThemeChoice): boolean {
  return (
    choice === "dark" ||
    (choice === "system" && (themeMedia()?.matches ?? false))
  );
}

/**
 * Browser-Leiste mitfaerben. Next setzt zwei `theme-color`-Angaben nach der
 * Systemeinstellung; waehlt man in der App etwas anderes, muss die Wahl gelten,
 * sonst bliebe die Chrome-Toolbar im Dunkelmodus hell.
 */
function syncChromeColor(): void {
  if (typeof document === "undefined") return;
  const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
  if (!metas.length) return;
  const farbe = getComputedStyle(document.documentElement)
    .getPropertyValue("--chrome-color")
    .trim();
  if (!farbe) return;
  // Die Medien-Angaben entfernen, sonst ueberschreiben sie die Wahl aus der App.
  for (const meta of metas) meta.removeAttribute("media");
  for (const meta of metas.slice(1)) meta.remove();
  metas[0]?.setAttribute("content", farbe);
}

function applyTheme(choice: ThemeChoice): boolean {
  const dark = themeIsDark(choice);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    syncChromeColor();
  }
  return dark;
}

interface AppShellProps {
  /** Aktueller Kartentyp und seine Auswahl (Kopfzeile, mobil wie Desktop). */
  layer: Layer;
  onLayerChange: (layer: Layer) => void;
  /** Modus der Suchkarte: normale Maske oder Schnellwahl-Ring. */
  searchMode: SearchMode;
  onSearchModeChange: (mode: SearchMode) => void;
  /** „In der Naehe" beim Start anzeigen? */
  nearbyOnStart: boolean;
  onNearbyOnStartChange: (on: boolean) => void;
  /** Meldungen liegen als Sheet über der Suchansicht. */
  messagesOpen: boolean;
  onMessagesToggle: () => void;
  /** Einstellungen als Sheet: offen, Unterseite, Toggle und Schliessen. */
  settings: SettingsSheetNav;
  /** Warnbanner unter der Kopfzeile (oder nichts). */
  alert?: React.ReactNode;
  /** Laeuft ein Begleiter? Steuert den Punkt im Kopfzeilen-Eintrag. */
  companionActive?: boolean;
  /** Ist die Begleiter-Ansicht offen? */
  companionOpen: boolean;
  onCompanionToggle: () => void;
  /** Anzahl wichtiger Meldungen (Badge an der Glocke); 0 = kein Badge. */
  alertCount?: number;
  /** The map fills the stage; panels float above it. */
  map: React.ReactNode;
  /** „Jetzt planen“ im Fahrtenbuch: zurueck in die Verbindungssuche. */
  onPlanJourney?: () => void;
  children: React.ReactNode;
}

export function AppShell({
  messagesOpen,
  onMessagesToggle,
  settings,
  layer,
  onLayerChange,
  searchMode,
  onSearchModeChange,
  nearbyOnStart,
  onNearbyOnStartChange,
  alert,
  companionActive = false,
  companionOpen,
  onCompanionToggle,
  alertCount = 0,
  map,
  onPlanJourney,
  children,
}: AppShellProps) {
  const t = useT();
  const locale = useLocale();

  /*
    Einstellungen: offen und Unterseite kommen als Ebene aus `TimetableApp`
    (dort liegt auch der Eintrag fuer die Zurueck-Taste). Theme und Kartentyp
    bleiben hier, weil das Sheet seine Werte braucht.
  */
  const settingsOpen = settings.open;
  const [theme, setTheme] = useState<ThemeChoice>("system");
  const [textSize, setTextSize] = useState<TextSize>("normal");
  const [vehicles, setVehicles] = useState(false);
  const [pushState, setPushState] = useState<MessagePushState>("off");
  const [pushError, setPushError] = useState("");
  const [journeyOpen, setJourneyOpen] = useState(false);
  const journeyLog = useJourneyLog();

  /*
    Fahrtenbuch ist eine Ebene wie die Sheets in `TimetableApp` (siehe
    `lib/backStack.ts`); die Einstellungen registrieren sich dort. Die native
    Kartenbedienung bleibt aussen vor — sie ist eine Werkzeugleiste, kein Blatt
    ueber der Seite.
  */
  useBackLayer("fahrtenbuch", journeyOpen, () => setJourneyOpen(false));

  // Gespeicherte Wahl anwenden und dem System folgen, solange "System" gilt.
  useEffect(() => {
    const stored =
      (window.localStorage?.getItem(THEME_KEY) as ThemeChoice | null) ??
      "system";
    setTheme(stored);
    applyTheme(stored);
    const media = themeMedia();
    const onChange = () => {
      if ((window.localStorage.getItem(THEME_KEY) ?? "system") === "system")
        applyTheme("system");
    };
    media?.addEventListener("change", onChange);
    return () => media?.removeEventListener("change", onChange);
  }, []);

  // Schriftgroesse: gespeicherte Stufe lesen und anwenden. `localStorage` kann
  // im privaten Modus werfen — dann bleibt es bei `normal`.
  useEffect(() => {
    let wahl: TextSize = "normal";
    const stored = getStoredItem(TEXT_SIZE_KEY);
    if (isTextSize(stored)) wahl = stored;
    setTextSize(wahl);
    applyTextSize(wahl);
  }, []);

  // Fahrzeuge: gespeicherte Wahl lesen und Änderungen sofort festhalten.
  useEffect(() => {
    setVehicles(getStoredItem(VEHICLES_KEY) === "1");
  }, []);

  const chooseVehicles = (on: boolean) => {
    setStoredItem(VEHICLES_KEY, on ? "1" : "0");
    setVehicles(on);
    window.dispatchEvent(new Event(VEHICLES_CHANGE_EVENT));
  };

  const refreshPushState = useCallback(async () => {
    setPushState(await currentMessagePushState());
  }, []);

  // Beim Start und beim Oeffnen der Einstellungen den echten Geraetezustand lesen.
  useEffect(() => {
    void refreshPushState();
  }, [refreshPushState, settingsOpen]);

  const choosePush = async (on: boolean): Promise<boolean> => {
    const next = on
      ? await enableMessagePush(locale as Locale)
      : await disableMessagePush();
    setPushState(next);
    setPushError(next === "error" ? messagePushLastError() : "");
    return next === (on ? "on" : "off");
  };

  const chooseTheme = (choice: ThemeChoice) => {
    window.localStorage?.setItem(THEME_KEY, choice);
    setTheme(choice);
    applyTheme(choice);
  };

  const chooseTextSize = (size: TextSize) => {
    /*
      Erst anwenden, dann merken: wirft `localStorage` (privater Modus), gilt
      die Wahl wenigstens fuer diese Sitzung — vorher passierte sichtbar nichts.
    */
    setTextSize(size);
    applyTextSize(size);
    writeTextSize(size);
  };

  const settingsState: SettingsSheetState = {
    ...settings,
    /*
      Der Kopfzeilen-Knopf schliesst das Sheet ganz; geoeffnet weicht das
      Fahrtenbuch, damit nicht zwei Blaetter uebereinander liegen.
    */
    toggle: () => {
      if (!settings.open) setJourneyOpen(false);
      settings.toggle();
    },
    layer,
    onLayerChange,
    searchMode,
    onSearchModeChange,
    nearbyOnStart,
    onNearbyOnStartChange,
    theme,
    onThemeChange: chooseTheme,
    textSize,
    onTextSizeChange: chooseTextSize,
    vehicles,
    onVehiclesChange: chooseVehicles,
    pushState,
    pushError,
    onPushToggle: choosePush,
    locale: locale as Locale,
    journeyCount: journeyLog.totalTrips,
    onOpenJourneyBook: () => {
      settings.close();
      /*
        Der Eintrag verschwindet gleich; den Fokus vor dem Oeffnen auf den
        Einstellungen-Knopf setzen, damit `useDialog` ihn beim Schliessen
        wiederherstellt.
      */
      document
        .querySelector<HTMLElement>("[data-settings-trigger]")
        ?.focus();
      setJourneyOpen(true);
    },
  };

  /*
    Scroll-Waechter fuer die horizontalen Leisten (Favoriten, Chips, Etappen):
    setzt je Leiste, ob links bzw. rechts noch etwas kommt. Nur dort wird
    ausgefadet — die erste Kachel bleibt am Anfang der Liste voll sichtbar.
    Beobachtet wird das Dokument, damit auch spaeter gerenderte Listen erfasst
    sind (die Leisten entstehen in verschiedenen Ansichten).
  */
  useEffect(() => {
    const update = () => {
      for (const el of document.querySelectorAll<HTMLElement>(".fav-scroll")) {
        const overflow = el.scrollWidth - el.clientWidth;
        if (overflow <= 1) {
          el.removeAttribute("data-fade-left");
          el.removeAttribute("data-fade-right");
          continue;
        }
        el.toggleAttribute("data-fade-left", el.scrollLeft > 1);
        el.toggleAttribute(
          "data-fade-right",
          el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
        );
      }
    };
    update();
    document.addEventListener("scroll", update, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", update);
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      /*
        `inset-0` plus Sicherheitsrand oben: die Flaeche deckt den ganzen
        Bildschirm ab (auch hinter den Systemleisten), der Inhalt bleibt aber
        innerhalb der sicheren Zone.
      */
      /*
        Nur oben: der Systemleiste oben muss der Inhalt ausweichen. Unten
        uebernehmen die Blaetter selbst den Sicherheitsrand, weil ein
        `padding-bottom: env(...)` an einem bodenverankerten Element laut
        Chromes edge-to-edge-Leitfaden den "chin" einfriert.
      */
      style={{ paddingTop: "env(safe-area-inset-top)" }}
      /*
        Flaechenfarbe, nicht Grundfarbe: im randlosen Betrieb zeigt der Streifen
        hinter der Statusleiste diese Farbe, und er sitzt direkt unter der
        Kopfzeile. Mit der Grundfarbe entstand dort ein sichtbarer Absatz
        zwischen Kopf und Systemleiste.
      */
      className="fixed inset-0 flex flex-col bg-[var(--surface)]"
    >
      {/*
        Erster fokussierbarer Punkt: ein Sprung ueber Kopfzeile und Menues
        direkt zum Inhalt (WCAG 2.4.1). Unsichtbar, bis er den Fokus hat.
      */}
      <a
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          inhaltFokussieren();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-[60px] focus:z-[100] focus:rounded-[var(--radius-field)] focus:bg-[var(--brand)] focus:px-4 focus:py-2 focus:text-[var(--on-line)] focus:shadow-[var(--shadow-panel)]"
      >
        {t("shell.skipToContent")}
      </a>

      {/* Registriert den Service Worker (noetig fuer das Installations-Angebot). */}
      <ServiceWorkerRegistrar />
      <TopBar
        messagesOpen={messagesOpen}
        alertCount={alertCount}
        onMessagesToggle={onMessagesToggle}
        settings={settingsState}
        companionActive={companionActive}
        companionOpen={companionOpen}
        onCompanionToggle={onCompanionToggle}
      />

      {/*
        Alles unter der Kopfzeile in EINEM Rahmen. Das Einstellungs-Sheet liegt
        wie Meldungen und Fahrtenbuch in einer eigenen Ebene darueber; der Rest
        bleibt bedienbar, solange das Blatt nicht modal ist.
      */}
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Installations-Leiste direkt unter der Kopfzeile, nicht im Menue. */}
        <InstallBar />

        {/*
        Warnbanner fuer Meldungen der hoechsten Stufe (Streik, Sperre). Steht
        direkt unter der Kopfzeile, ueber der Karte — so sieht man es beim
        Oeffnen, ohne den Weg in den Fahrplan zu blockieren.
      */}
        {alert}

        <main
          id="main-content"
          tabIndex={-1}
          className="relative flex-1 overflow-hidden outline-none"
        >
          {/*
          Der Inhalt liegt über der Karte und ist standardmäßig klickdurchlässig.
          Nur echte Flächen (`[data-map-overlay]`) fangen Klicks ab — sonst
          deckt die Overlay-Ebene die ganze Karte ab und die Karte bekommt nichts
          mehr: die Karte lässt sich dann weder ziehen noch antippen.
        */}
          <div
            data-search-layer=""
            /*
              Fahrtenbuch oder Einstellungen offen: die Karte bleibt (wie beim
              Fahrtbegleiter) frei, aber Suchmaske und alle anderen Sheets im
              Hintergrund weichen, solange das Blatt steht. `hidden` nimmt sie
              auch aus Fokus und Screenreader — nach dem Schliessen ist alles
              zurueck.
            */
            hidden={journeyOpen || settingsOpen}
            className="pointer-events-none absolute inset-0 z-10 [&_[data-map-overlay]]:pointer-events-auto"
          >
            {children}
          </div>

          {/*
          Die Karte steht im DOM NACH dem Inhalt, obwohl sie optisch dahinter
          liegt (z-0 gegen z-10). Grund: die Tastatur lief erst durch die
          Kartenfläche und ihre Knöpfe, bevor sie „Start" erreichte. Seit die Kartenbedienung nativ ist, sind deren
          Knöpfe echte Tab-Ziele — die Reihenfolge bleibt deshalb besonders
          wichtig. Optisch ändert sie nichts: beide Ebenen sind absolut
          positioniert.
        */}
          {/*
            `bg-[var(--map-land)]`: die Flaeche zeigt schon den Kartenton,
            bevor der MapLibre-Chunk da ist (und damit `.maplibregl-map` im
            DOM). Sonst stand hier die Seitenfarbe — im hellen Modus Weiss
            gegen den grauen Kartenhintergrund.
          */}
          <div className="absolute inset-0 z-0 bg-[var(--map-land)]">{map}</div>
        </main>
      </div>

      {/*
        Einstellungen im selben Blatt-Aufbau wie Meldungen und Fahrtenbuch:
        Ebene ueber der Karte, mobil ziehbares Bottom-Sheet (startet ganz), auf
        dem Desktop die Karte in der linken Spalte. Liegt VOR dem Fahrtenbuch im
        Baum, damit dieses beim Oeffnen darueber liegt.
      */}
      <div className="pointer-events-none fixed inset-0 z-40 md:top-[var(--bar-height)]">
        <SheetStage offen={settings.open}>
          {({ state }) =>
            state && (
              <div data-sheet-state={state}>
                <SettingsSheet state={settingsState} />
              </div>
            )
          }
        </SheetStage>
      </div>

      {/*
        Fahrtenbuch im selben Blatt-Aufbau wie Meldungen und Fahrtbegleiter:
        Ebene ueber der Karte, mobil ziehbares Bottom-Sheet, auf dem Desktop
        die Karte in der linken Spalte.
      */}
      <div className="pointer-events-none fixed inset-0 z-40 md:top-[var(--bar-height)]">
        <SheetStage offen={journeyOpen}>
          {({ state }) =>
            state && (
              <div data-sheet-state={state}>
                <JourneyBookDialog
                  onClose={() => setJourneyOpen(false)}
                  onPlan={() => {
                    setJourneyOpen(false);
                    onPlanJourney?.();
                  }}
                />
              </div>
            )
          }
        </SheetStage>
      </div>
    </div>
  );
}
