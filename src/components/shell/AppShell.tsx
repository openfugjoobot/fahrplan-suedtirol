"use client";

import { BrandLink } from "./BrandLink";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  currentMessagePushState,
  disableMessagePush,
  enableMessagePush,
  messagePushLastError,
  type MessagePushState,
} from "@/lib/messagePush";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useLocale, useT } from "@/i18n/provider";
import { LOCALES, appPath, type Locale } from "@/i18n/config";
import {
  InstallBar,
  ServiceWorkerRegistrar,
} from "@/components/pwa/InstallPrompt";
import { THEME_KEY, type ThemeChoice } from "@/components/shell/theme";
import {
  TEXT_SIZE_KEY,
  TEXT_SIZE_ORDER,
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
import type { MessageKey } from "@/i18n/messages";
import type { Layer } from "@/components/map/mapLayer";
import type { MapViewMode } from "@/components/map/mapViewMode";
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

const THEME_LABEL: Record<ThemeChoice, MessageKey> = {
  system: "shell.themeSystem",
  light: "shell.themeLight",
  dark: "shell.themeDark",
};
/** Reihenfolge im Menue: System zuerst, dann Dunkel, dann Hell. */
const THEME_ORDER: ThemeChoice[] = ["system", "dark", "light"];
/** Symbol je Zustand: Bildschirm, Mond, Sonne. */
const THEME_ICON: Record<ThemeChoice, IconName> = {
  system: "monitor",
  dark: "moon",
  light: "sun",
};

/** Katalogschluessel je Schriftgroesse — die Anzeige laeuft ueber `t()`. */
const TEXT_SIZE_LABEL: Record<TextSize, MessageKey> = {
  small: "shell.textSizeSmall",
  normal: "shell.textSizeNormal",
  large: "shell.textSizeLarge",
};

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

/** Die drei Kartentypen — Auswahl sitzt in der Kopfzeile, nicht mehr auf der Karte. */
const MAP_LAYERS: Array<{ id: Layer; label: MessageKey; icon: IconName }> = [
  { id: "standard", label: "shell.layerStandard", icon: "map" },
  { id: "satellite", label: "shell.layerSatellite", icon: "globe" },
  { id: "contrast", label: "shell.layerContrast", icon: "contrast" },
];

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
  /**
   * Aktuelle Kartendrehung in Grad. Gehoert hierher, nicht in die Suchspalte:
   * der Modus-Knopf sitzt auf der Karte und muss in jeder Ansicht erreichbar
   * sein (gemeldet 30.10.). Die Nadel darin zeigt damit, wo Norden liegt.
   */
  bearing: number;
  /** Aktueller Kartenmodus (Ausrichtung) — „Norden oben" oder „Kurs folgen". */
  mapViewMode: MapViewMode;
  /** Ein Tipp schaltet den naechsten Kartenmodus ein. */
  onMapViewModeToggle: () => void;
  /**
   * Kartenbedienung auf-/zugeklappt. Beim Aufklappen weichen die Suchmasken
   * (Wunsch 21.12.): wer die Kartenknoepfe holt, will die Karte sehen.
   */
  onNavOpenChange?: (open: boolean) => void;
  /** Karte vergroessern bzw. verkleinern (Knoepfe ueber dem Massstab). */
  onZoomIn: () => void;
  onZoomOut: () => void;
  /** Standort ermitteln und die Karte dorthin ziehen (Druckknopf). */
  onLocate: () => void;
  /**
   * Mobil ist unten ein Sheet sichtbar: dann weichen Zoom und Nord-Knopf dem
   * Blatt. Auf dem Desktop stehen sie immer unten rechts (`md:flex`).
   */
  bottomSheetVisible?: boolean;
  /** „Jetzt planen“ im Fahrtenbuch: zurueck in die Verbindungssuche. */
  onPlanJourney?: () => void;
  children: React.ReactNode;
}

/**
 * Marke und ein einziger Eintrag rechts: die Meldungen. Früher hing hier ein
 * Burgermenü mit Schublade und zwei Tabs („Suche", „Meldungen") — die Suche ist
 * aber die Grundansicht, und ohne Tab braucht sie keinen Eintrag. Kein eigener
 * Farbwert: alles läuft über Tokens.
 */
export function TopBar({
  messagesOpen,
  alertCount = 0,
  onMessagesToggle,
  settings,
  companionActive = false,
  companionOpen,
  onCompanionToggle,
}: {
  messagesOpen: boolean;
  /** Zahl im Badge am Megafon: wichtige Meldungen, dauerhaft sichtbar. */
  alertCount?: number;
  onMessagesToggle: () => void;
  /** Einstellungsmenue: offen? welcher Bereich? und die Umschalter. */
  settings: SettingsMenuState;
  /** Laeuft ein Begleiter? */
  companionActive?: boolean;
  /** Begleiter-Ansicht offen? */
  companionOpen: boolean;
  onCompanionToggle: () => void;
}) {
  const t = useT();
  const locale = useLocale();

  return (
    <header className="relative z-30 flex h-[var(--bar-height-mobile)] items-center border-b border-[var(--line)] bg-[var(--surface)]/92 backdrop-blur md:h-[var(--bar-height)]">
      {/*
        Marke und Titel: gemeinsame Komponente mit der Landing Page, damit
        Schriftgroesse, Abstand und Dunkelmodus nicht wieder auseinanderlaufen
        (gemeldet 30.10.).

        Der Link fuehrt auf die AUSKUNFT derselben Sprache, nicht zurueck auf die
        Landing Page (Wunsch 13.12.). In der App soll der Titel immer nur zum
        Fahrplan fuehren — vorher verliess der Tipp die App und zeigte die
        Uebersichtsseite.
      */}
      <BrandLink href={`/${appPath(locale)}`} className="pl-4 pr-4 md:pl-6" />

      <div className="ml-auto flex shrink-0 items-center gap-1 pr-3 md:pr-6">
        {/* Der Begleiter-Eintrag erscheint nur, solange eine Fahrt laeuft.
            Ohne Fahrt waere er ein toter Menuepunkt. */}
        {companionActive ? (
          <button
            type="button"
            aria-expanded={companionOpen}
            onClick={onCompanionToggle}
            className={cn(
              "flex h-11 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-sm text-[var(--ink-muted)] hover:bg-[var(--brand-soft)] md:h-9",
              companionOpen &&
                "bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]",
            )}
          >
            <span className="relative shrink-0">
              <Icon name="route" size={16} />
              {companionActive ? (
                <span
                  aria-hidden
                  className="absolute -right-1 -top-0.5 size-2 rounded-full bg-[var(--brand)] ring-2 ring-[var(--surface)]"
                />
              ) : null}
            </span>
            <span className="hidden md:inline">{t("companion.title")}</span>
            <span className="sr-only md:hidden">{t("companion.title")}</span>
            {companionActive ? (
              <span className="sr-only">, {t("companion.active")}</span>
            ) : null}
          </button>
        ) : null}

        <button
          type="button"
          aria-expanded={messagesOpen}
          /*
            KEIN `aria-label` hier. WCAG 2.5.3 (`label-content-name-mismatch`)
            verlangt, dass der sichtbare Text im zugaenglichen Namen vorkommt.
            Ohne eigenen Namen ist der Inhalt der Name — Zaehler plus
            „Meldungen", also genau das, was dasteht.
          */
          onClick={onMessagesToggle}
          className={cn(
            "flex h-11 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-sm text-[var(--ink-muted)] hover:bg-[var(--brand-soft)] md:h-9",
            messagesOpen &&
              "bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]",
          )}
        >
          <Icon name="megaphone" size={16} />
          {/*
            Zaehler statt Punkt: die Zahl sagt, wie viel zu lesen ist. Bleibt
            stehen, solange wichtige Meldungen aktiv sind.
          */}
          {alertCount > 0 ? (
            <span
              data-testid="messages-badge"
              aria-label={t("shell.badgeCount", {
                count: alertCount > 9 ? "9+" : String(alertCount),
              })}
              className="grid h-5 min-w-5 place-items-center rounded-full bg-[var(--delay)] px-1 text-xs font-bold leading-5 text-[var(--on-delay)] tabular"
            >
              {alertCount > 9 ? "9+" : alertCount}
            </span>
          ) : null}
          {/*
            Mobil ist nur das Megafon zu sehen; `sr-only` gibt dem Knopf
            trotzdem einen Namen. Mit `hidden` fehlte er komplett — axe:
            `button-name` (critical), gemessen 28.11.
          */}
          <span className="sr-only md:not-sr-only">{t("shell.messages")}</span>
        </button>

        {/*
          Ein Einstellungs-Knopf statt zweier Menüs (Wunsch 31.10.): Kartentyp
          und Darstellung stehen jetzt zusammen, und zwar zweistufig. Stufe 1
          ist die Uebersicht (zwei Eintraege), Stufe 2 die Auswahl. Damit passt
          die Leiste auf dem Telefon ohne abgeschnittene Symbole.

          Der Knopf zeigt das Symbol der aktuellen Wahl nicht mehr an: bei zwei
          Bereichen waere eines davon immer falsch.
        */}
        <button
          type="button"
          /*
            Marke fuer den Klick-daneben-Handler des Menues: Ohne sie schloss
            der Pointerdown das Menue und der Klick desselben Tipps oeffnete es
            sofort wieder — der Knopf liess sich nicht zuklappen (gemeldet
            08.12.).
          */
          data-settings-trigger
          aria-expanded={settings.open}
          aria-haspopup="menu"
          aria-label={t("shell.settings")}
          onClick={settings.toggle}
          className={cn(
            "flex h-11 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-sm text-[var(--ink-muted)] hover:bg-[var(--brand-soft)] md:h-9",
            settings.open &&
              "bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]",
          )}
        >
          <Icon name="settings" size={16} />
          <span className="hidden md:inline">{t("shell.settings")}</span>
        </button>
      </div>
    </header>
  );
}

/**
 * Welcher Bereich des Einstellungsmenues offen ist (`null` = Uebersicht).
 *
 * Die Reihenfolge der Uebersicht: erst was die Karte zeigt (Karte, Fahrzeuge),
 * dann wie sie aussieht (Darstellung, Schriftgroesse), dann die Suche, zuletzt
 * die Sprache — der Wechsel laedt die Seite neu und gehoert ans Ende
 * (geordnet 16.12.).
 */
type SettingsSection =
  | "map"
  | "vehicles"
  | "push"
  | "appearance"
  | "textSize"
  | "searchMode"
  | "nearby"
  | "language"
  | null;

interface SettingsMenuState {
  open: boolean;
  section: SettingsSection;
  toggle: () => void;
  /** Stufe wechseln; `null` zurueck in die Uebersicht. */
  setSection: (section: SettingsSection) => void;
  layer: Layer;
  onLayerChange: (layer: Layer) => void;
  theme: ThemeChoice;
  onThemeChange: (choice: ThemeChoice) => void;
  /** Eingabe der Suchkarte: Maske oder Schnellwahl. */
  searchMode: SearchMode;
  onSearchModeChange: (mode: SearchMode) => void;
  /** „In der Naehe" beim Start anzeigen? */
  nearbyOnStart: boolean;
  onNearbyOnStartChange: (on: boolean) => void;
  /** Push-Benachrichtigungen fuer Meldungen auf diesem Geraet. */
  pushState: MessagePushState;
  pushError: string;
  onPushToggle: (on: boolean) => Promise<boolean>;
  /** Schriftgroesse der ganzen Oberflaeche. */
  textSize: TextSize;
  onTextSizeChange: (size: TextSize) => void;
  /** Fahrzeugpositionen an/aus. */
  vehicles: boolean;
  onVehiclesChange: (on: boolean) => void;
  /** Aktuelle Sprache — markiert den Eintrag im Sprachmenue. */
  locale: Locale;
  /** Fahrtenbuch: Anzahl und Oeffnen des Dialogs. */
  journeyCount: number;
  onOpenJourneyBook: () => void;
}

/** Eigenname je Sprache: „Deutsch" findet man auch, wenn die App italienisch ist. */
const SPRACHNAMEN: Record<Locale, string> = {
  de: "Deutsch",
  it: "Italiano",
  en: "English",
};

/**
 * Erste Stufe: Eintrag mit aktuellem Wert rechts und Pfeil in die Unterseite.
 * Alle Eintraege sehen gleich aus — auch die beiden Schalter (Fahrzeuge,
 * Schnellwahl) statt Kaestchen (Wunsch 16.12.).
 */
function SettingsRow({
  icon,
  label,
  value,
  onOpen,
  first = false,
  haspopup = "menu",
}: {
  icon: IconName;
  label: string;
  value: string;
  onOpen: () => void;
  /** Erste Zeile: keine Trennlinie oben. */
  first?: boolean;
  /** Menuepunkt mit Unterseite oder Ausloeser fuer einen Dialog. */
  haspopup?: "menu" | "dialog";
}) {
  return (
    <button
      type="button"
      role="menuitem"
      aria-haspopup={haspopup}
      onClick={onOpen}
      className={cn(
        "flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-[var(--ink)] hover:bg-[var(--brand-soft)]",
        !first && "border-t border-[var(--line)]",
      )}
    >
      <Icon name={icon} size={16} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 text-sm text-[var(--ink-muted)]">{value}</span>
      <Icon
        name="chevron-right"
        size={15}
        className="shrink-0 text-[var(--ink-muted)]"
      />
    </button>
  );
}

/** Zweite Stufe: ein Wert zur Auswahl, Haken am gewaehlten. */
function SettingsChoiceRow({
  icon,
  label,
  checked,
  onSelect,
}: {
  icon: IconName;
  label: string;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--brand-soft)]",
        checked && "font-semibold text-[var(--brand-strong)]",
      )}
    >
      <Icon name={icon} size={15} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {checked ? <Icon name="circle-check" size={15} /> : null}
    </button>
  );
}

/**
 * Einstellungen: Karte und Darstellung in einem Menue, zweistufig.
 *
 * Stufe 1 nennt die beiden Bereiche mit ihrer aktuellen Wahl ("Karte:
 * Standard"), Stufe 2 die drei Moeglichkeiten mit Haken und einem Weg zurueck.
 * Vorher lagen zwei Menues nebeneinander in der Leiste, jedes mit eigenem
 * Symbol — auf dem Telefon wurde das eng (Wunsch 31.10.).
 */
function SettingsMenu({ state }: { state: SettingsMenuState }) {
  const t = useT();
  const ref = useRef<HTMLDivElement | null>(null);
  /*
    Die Uebersicht ist die hoechste Stufe. Ihre gemessene Hoehe bleibt als
    Mindesthoehe stehen, wenn eine Unterseite mit weniger Zeilen gezeigt wird —
    sonst springt das Menue bei jedem Wechsel zwischen gross und klein.
  */
  const [overviewHeight, setOverviewHeight] = useState<number | null>(null);
  useEffect(() => {
    if (!state.open || state.section !== null) return;
    const el = ref.current;
    if (el) setOverviewHeight(el.getBoundingClientRect().height);
  }, [state.open, state.section]);

  /* Klick daneben oder Escape: zu. Escape geht erst eine Stufe zurueck,
     damit man nicht versehentlich das ganze Menue verliert. */
  useEffect(() => {
    if (!state.open) return;
    const onDown = (event: PointerEvent) => {
      const ziel = event.target as HTMLElement | null;
      if (ref.current?.contains(ziel)) return;
      /*
        Der Einstellungen-Knopf schaltet selbst. Wuerde der Handler ihn
        zusaetzlich schliessen, liefe der Klick danach ins Leere und oeffnete
        das Menue wieder — genau das passierte beim zweiten Tipp (gemeldet
        08.12.).
      */
      if (ziel?.closest("[data-settings-trigger]")) return;
      state.toggle();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (state.section) state.setSection(null);
      else state.toggle();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [state]);

  if (!state.open) return null;

  const aktuellKarte = t(
    MAP_LAYERS.find((e) => e.id === state.layer)?.label ??
      "shell.layerStandard",
  );
  const pushValue =
    state.pushState === "on"
      ? t("shell.pushOn")
      : state.pushState === "unsupported" || state.pushState === "install"
        ? t("shell.pushUnavailable")
        : t("shell.pushOff");

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={t("shell.settings")}
      style={overviewHeight ? { minHeight: overviewHeight } : undefined}
      className="absolute right-3 top-full z-50 mt-1 w-64 overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-panel)] md:right-6"
    >
      {state.section === null ? (
        <>
          {/*
            Reihenfolge (16.12.): erst was die Karte zeigt, dann wie sie
            aussieht, dann die Suche, zuletzt die Sprache (Seitenwechsel).
          */}
          <SettingsRow
            first
            icon="map"
            label={t("shell.map")}
            value={aktuellKarte}
            onOpen={() => state.setSection("map")}
          />
          <SettingsRow
            icon="bus"
            label={t("shell.vehicles")}
            value={t(
              state.vehicles ? "shell.vehiclesShow" : "shell.vehiclesHide",
            )}
            onOpen={() => state.setSection("vehicles")}
          />
          <SettingsRow
            icon="megaphone"
            label={t("shell.push")}
            value={pushValue}
            onOpen={() => state.setSection("push")}
          />
          <SettingsRow
            icon="sun"
            label={t("shell.theme")}
            value={t(THEME_LABEL[state.theme])}
            onOpen={() => state.setSection("appearance")}
          />
          <SettingsRow
            icon="a-large-small"
            label={t("shell.textSize")}
            value={t(TEXT_SIZE_LABEL[state.textSize])}
            onOpen={() => state.setSection("textSize")}
          />
          {/*
            Schnellwahl statt Maske: der Umschalter liegt hier statt auf der
            Suchkarte (Wunsch 16.12.). Als normaler Menuepunkt mit Wert und
            Unterseite, damit er wie die anderen aussieht.
          */}
          <SettingsRow
            icon="search"
            label={t("shell.search")}
            value={t(
              state.searchMode === "ring" ? "ring.title" : "shell.searchMask",
            )}
            onOpen={() => state.setSection("searchMode")}
          />
          <SettingsRow
            icon="locate-fixed"
            label={t("shell.nearbyOnStart")}
            value={t(
              state.nearbyOnStart ? "shell.nearbyOn" : "shell.nearbyOff",
            )}
            onOpen={() => state.setSection("nearby")}
          />
          <SettingsRow
            icon="book"
            label={t("shell.journeyBook")}
            value={
              state.journeyCount === 0
                ? t("shell.journeyEmpty")
                : t(
                    state.journeyCount === 1
                      ? "journey.tripsOne"
                      : "journey.tripsMany",
                    { count: state.journeyCount },
                  )
            }
            haspopup="dialog"
            onOpen={state.onOpenJourneyBook}
          />
          {/*
            Sprache zuletzt: Wer die Auskunft auf Italienisch braucht, will sie
            hier umstellen, nicht erst zurueck zur Website (gemessen 07.12.).
            Ein Sprachwechsel ist ein voller Seitenaufruf — der Zustand der
            Suche geht dabei ohnehin verloren.
          */}
          <SettingsRow
            icon="globe"
            label={t("shell.language")}
            value={SPRACHNAMEN[state.locale]}
            onOpen={() => state.setSection("language")}
          />
        </>
      ) : (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => state.setSection(null)}
            className="flex w-full items-center gap-1.5 border-b border-[var(--line)] px-2.5 py-2 text-left text-sm text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
          >
            {/* `chevron-right` gespiegelt: ein eigenes Pfeil-Icon gibt es im Satz nicht. */}
            <Icon name="chevron-right" size={15} className="rotate-180" />
            {t("shell.back")}
          </button>
          {state.section === "language" ? (
            LOCALES.map((code) => (
              <a
                key={code}
                role="menuitem"
                href={`/${appPath(code)}`}
                hrefLang={code}
                lang={code}
                className={cn(
                  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--brand-soft)]",
                  code === state.locale &&
                    "font-semibold text-[var(--brand-strong)]",
                )}
              >
                <span className="min-w-0 flex-1 truncate">
                  {SPRACHNAMEN[code]}
                </span>
                {code === state.locale ? (
                  <Icon name="circle-check" size={15} />
                ) : null}
              </a>
            ))
          ) : state.section === "textSize" ? (
            <div role="group" aria-label={t("shell.textSize")}>
              {TEXT_SIZE_ORDER.map((id) => (
                <SettingsChoiceRow
                  key={id}
                  icon="a-large-small"
                  label={t(TEXT_SIZE_LABEL[id])}
                  checked={state.textSize === id}
                  onSelect={() => {
                    state.onTextSizeChange(id);
                    state.toggle();
                  }}
                />
              ))}
            </div>
          ) : state.section === "vehicles" ? (
            <div role="group" aria-label={t("shell.vehicles")}>
              <SettingsChoiceRow
                icon="bus"
                label={t("shell.vehiclesShow")}
                checked={state.vehicles}
                onSelect={() => {
                  state.onVehiclesChange(true);
                  state.toggle();
                }}
              />
              <SettingsChoiceRow
                icon="ban"
                label={t("shell.vehiclesHide")}
                checked={!state.vehicles}
                onSelect={() => {
                  state.onVehiclesChange(false);
                  state.toggle();
                }}
              />
            </div>
          ) : state.section === "nearby" ? (
            <div role="group" aria-label={t("shell.nearbyOnStart")}>
              <SettingsChoiceRow
                icon="locate-fixed"
                label={t("shell.nearbyOn")}
                checked={state.nearbyOnStart}
                onSelect={() => {
                  state.onNearbyOnStartChange(true);
                  state.toggle();
                }}
              />
              <SettingsChoiceRow
                icon="ban"
                label={t("shell.nearbyOff")}
                checked={!state.nearbyOnStart}
                onSelect={() => {
                  state.onNearbyOnStartChange(false);
                  state.toggle();
                }}
              />
            </div>
          ) : state.section === "push" ? (
            <div role="group" aria-label={t("shell.push")}>
              {state.pushState === "unsupported" ||
              state.pushState === "install" ? (
                <p className="px-3 py-2 text-sm text-[var(--ink-muted)]">
                  {t(
                    state.pushState === "install"
                      ? "shell.pushInstall"
                      : "shell.pushUnsupported",
                  )}
                </p>
              ) : (
                <>
                  {state.pushState === "denied" && (
                    <p className="px-3 py-2 text-xs text-[var(--ink-muted)]">
                      {t("shell.pushDenied")}
                    </p>
                  )}
                  {state.pushState === "error" && (
                    <p className="px-3 py-2 text-xs text-[var(--cancel)]">
                      {t("shell.pushError")}
                      {state.pushError ? ` (${state.pushError})` : ""}
                    </p>
                  )}
                  <SettingsChoiceRow
                    icon="megaphone"
                    label={t("shell.pushOn")}
                    checked={state.pushState === "on"}
                    onSelect={() => {
                      void state.onPushToggle(true).then((ok) => {
                        if (ok) state.toggle();
                      });
                    }}
                  />
                  <SettingsChoiceRow
                    icon="ban"
                    label={t("shell.pushOff")}
                    checked={
                      state.pushState === "off" ||
                      state.pushState === "denied" ||
                      state.pushState === "error"
                    }
                    onSelect={() => {
                      void state.onPushToggle(false).then((ok) => {
                        if (ok) state.toggle();
                      });
                    }}
                  />
                </>
              )}
            </div>
          ) : state.section === "searchMode" ? (
            <div role="group" aria-label={t("shell.search")}>
              <SettingsChoiceRow
                icon="search"
                label={t("shell.searchMask")}
                checked={state.searchMode === "mask"}
                onSelect={() => {
                  state.onSearchModeChange("mask");
                  state.toggle();
                }}
              />
              <SettingsChoiceRow
                icon="circle-dot"
                label={t("ring.title")}
                checked={state.searchMode === "ring"}
                onSelect={() => {
                  state.onSearchModeChange("ring");
                  state.toggle();
                }}
              />
            </div>
          ) : (
            (state.section === "map"
              ? MAP_LAYERS
              : THEME_ORDER.map((id) => ({
                  id,
                  label: THEME_LABEL[id],
                  icon: THEME_ICON[id],
                }))
            ).map((eintrag) => {
              const gewaehlt =
                state.section === "map"
                  ? state.layer === eintrag.id
                  : state.theme === eintrag.id;
              return (
                <SettingsChoiceRow
                  key={eintrag.id}
                  icon={eintrag.icon}
                  label={t(eintrag.label)}
                  checked={gewaehlt}
                  onSelect={() => {
                    if (state.section === "map")
                      state.onLayerChange(eintrag.id as Layer);
                    else state.onThemeChange(eintrag.id as ThemeChoice);
                    state.toggle();
                  }}
                />
              );
            })
          )}
        </>
      )}
    </div>
  );
}

/** Karte ist die Bühne: sie füllt den Bildschirm, Flächen schweben darüber. */
export function AppShell({
  messagesOpen,
  onMessagesToggle,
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
  bearing,
  onZoomIn,
  onZoomOut,
  onLocate,
  mapViewMode,
  onMapViewModeToggle,
  onNavOpenChange,
  bottomSheetVisible = false,
  onPlanJourney,
  children,
}: AppShellProps) {
  const t = useT();
  const locale = useLocale();

  /*
    Einstellungsmenue: offen? welcher Bereich? Theme und Kartentyp liegen hier,
    weil das Menue in der Kopfzeile sitzt und beide Werte braucht.
  */
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [section, setSection] = useState<SettingsSection>(null);
  const [theme, setTheme] = useState<ThemeChoice>("system");
  const [textSize, setTextSize] = useState<TextSize>("normal");
  const [vehicles, setVehicles] = useState(false);
  const [pushState, setPushState] = useState<MessagePushState>("off");
  const [pushError, setPushError] = useState("");
  const [journeyOpen, setJourneyOpen] = useState(false);
  /** Karten-Navigation eingeklappt (nur der Schalter ist sichtbar). */
  const [navOpen, setNavOpen] = useState(false);
  const journeyLog = useJourneyLog();

  /*
    Zurueck-Taste: Einstellungen und Fahrtenbuch sind Ebenen wie die Sheets
    in `TimetableApp` (siehe `lib/backStack.ts`). Die Kartenbedienung bleibt
    aussen vor — sie ist eine Werkzeugleiste, kein Blatt ueber der Seite.
  */
  useBackLayer("einstellungen", settingsOpen, () => {
    setSettingsOpen(false);
    setSection(null);
  });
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

  const settings: SettingsMenuState = {
    open: settingsOpen,
    section,
    toggle: () => {
      setSettingsOpen((offen) => {
        if (offen) setSection(null); // naechstes Oeffnen beginnt in der Uebersicht
        return !offen;
      });
    },
    setSection,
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
      setSettingsOpen(false);
      setSection(null);
      /*
        Der Menuepunkt verschwindet gleich; den Fokus vor dem Oeffnen auf den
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
      <div className="relative">
        <TopBar
          messagesOpen={messagesOpen}
          alertCount={alertCount}
          onMessagesToggle={onMessagesToggle}
          settings={settings}
          companionActive={companionActive}
          companionOpen={companionOpen}
          onCompanionToggle={onCompanionToggle}
        />
        <SettingsMenu state={settings} />
      </div>

      {/*
        Alles unter der Kopfzeile in EINEM Rahmen: solange das Menue offen
        ist, tritt es geblurrt zurueck. Die Kopfzeile bleibt scharf, weil das
        Menue dort haengt (Wunsch 18.12.). `pointer-events-none` haelt Tipps
        auf der verschwommenen Flaeche davon ab, die Karte zu bedienen — sie
        schliessen nur das Menue.
      */}
      <div
        data-menu-blur={settingsOpen ? "1" : undefined}
        className={cn(
          "flex min-h-0 flex-1 flex-col transition-[filter] duration-[var(--motion-base)] ease-[var(--ease-out)] motion-reduce:transition-none",
          settingsOpen && "pointer-events-none blur-[3px]",
        )}
      >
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
          deckt die Overlay-Ebene die ganze Karte ab und Leaflet bekommt nichts
          mehr: die Karte lässt sich dann weder ziehen noch antippen.
        */}
          <div
            data-search-layer=""
            /*
              Fahrtenbuch offen: die Karte bleibt (wie beim Fahrtbegleiter)
              frei, aber Suchmaske und alle anderen Sheets im Hintergrund
              weichen, solange das Blatt steht. `hidden` nimmt sie auch aus
              Fokus und Screenreader — nach dem Schliessen ist alles zurueck.
            */
            hidden={journeyOpen}
            className="pointer-events-none absolute inset-0 z-10 [&_[data-map-overlay]]:pointer-events-auto"
          >
            {children}
          </div>
          {/*
            Kartennavigation: hinein, heraus, nach Norden und Standort —
            senkrecht ueber dem Massstab unten rechts. Anfangs ist nur ein
            Schalter sichtbar; er klappt die Knoepfe darueber auf/zu.

            Auf dem Desktop stehen sie immer da. Mobil weichen
            sie, sobald unten ein Sheet sichtbar ist (`hidden md:flex`), und
            kommen zurueck, sobald die Karte unten wieder frei liegt.

            Gemessen (30.10., 1440x900): Attribut 866–890. Der Schalter sitzt
            jetzt unten rechts bei `bottom: 40` (Unterkante 860) und haelt damit
            Abstand zur Attributionsleiste; der Massstab liegt links unten
            (`useMapInstance`). Die Knoepfe sind minimal kleiner (mobil 40 px,
            Desktop 32 px), die Unterkante bleibt gleich.

            `z-[5]`: ueber der Karte (`z-0`), aber UNTER der Such-/Overlay-Ebene
            (`z-10`, mit Karte und Sheets) — sonst liegen die Kartenknoepfe
            ueber einer aufgeklappten Suchmaske. Unter Kopfzeile (`z-30`) und
            Meldungen (`z-40`). Vorher lag der Nord-Knopf mit `z-0` hinter der
            Kartenfläche.
          */}
          <div
            data-testid="map-nav"
            /*
              Reine Sichtbedienung: Screenreader sollen die Kartenknöpfe nicht
              vorlesen (Wunsch 21.12.). Die Bedienung bleibt für Maus und
              Finger da; die Tab-Reihenfolge lässt sie aus, sonst landete der
              Fokus auf namenlosen Zielen.
            */
            aria-hidden="true"
            data-bottom-sheet-visible={bottomSheetVisible || journeyOpen ? "1" : undefined}
            className={cn(
              "pointer-events-none absolute z-[5] flex-col items-end gap-2",
              bottomSheetVisible || journeyOpen ? "hidden md:flex" : "flex",
            )}
            style={{ right: 12, bottom: 40 }}
          >
            <div
              aria-hidden={!navOpen}
              inert={!navOpen}
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
                navOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
              )}
            >
              <div
                id="map-nav-actions"
                data-testid="map-nav-actions"
                className="flex min-h-0 flex-col items-end gap-2 overflow-hidden"
              >
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="map-zoom-in"
                  onClick={onZoomIn}
                  aria-label={t("map.zoomIn")}
                  title={t("map.zoomIn")}
                  className="pointer-events-auto flex size-10 md:size-8 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)] shadow-[var(--shadow-panel)] hover:bg-[var(--brand-soft)]"
                >
                  <Icon name="plus" size={16} />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="map-zoom-out"
                  onClick={onZoomOut}
                  aria-label={t("map.zoomOut")}
                  title={t("map.zoomOut")}
                  className="pointer-events-auto flex size-10 md:size-8 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)] shadow-[var(--shadow-panel)] hover:bg-[var(--brand-soft)]"
                >
                  <Icon name="minus" size={16} />
                </button>
                {/*
                  Kartenmodus: EIN Knopf schaltet durch — „Norden oben" und
                  „Kurs folgen" (Karte dreht mit dem Geraetekurs). Die Nadel
                  zeigt, wo Norden liegt; im Kurs-Modus traegt der Knopf die
                  Markenfarbe.
                */}
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="map-view-mode"
                  onClick={onMapViewModeToggle}
                  /*
                    Drei Modi, ein Knopf: die Beschriftung sagt, was der
                    naechste Tipp TUT, nicht was gerade gilt.
                  */
                  aria-label={t(
                    mapViewMode === "north"
                      ? "map.modeToHeading"
                      : mapViewMode === "heading"
                        ? "map.modeToFree"
                        : "map.north",
                  )}
                  title={t(
                    mapViewMode === "north"
                      ? "map.modeToHeading"
                      : mapViewMode === "heading"
                        ? "map.modeToFree"
                        : "map.north",
                  )}
                  /* Gedrueckt heisst: die Karte ist aus der Nordfixierung geloest. */
                  aria-pressed={mapViewMode !== "north"}
                  className={cn(
                    "pointer-events-auto flex size-10 md:size-8 items-center justify-center rounded-[var(--radius-pill)] border shadow-[var(--shadow-panel)]",
                    mapViewMode !== "north"
                      ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                      : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]",
                  )}
                >
                  {/*
                    Nadel als SVG: zeigt nach oben = Norden. Der ganze Knopf
                    dreht mit, damit die Abweichung sichtbar ist.
                  */}
                  <svg
                    viewBox="0 0 24 24"
                    width="15"
                    height="15"
                    aria-hidden="true"
                    style={{ transform: `rotate(${-bearing}deg)` }}
                  >
                    <path d="M12 2 16 13 12 11 8 13z" fill="currentColor" />
                  </svg>
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="map-locate"
                  onClick={onLocate}
                  aria-label={t("map.locate")}
                  title={t("map.locate")}
                  className="pointer-events-auto flex size-10 md:size-8 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)] shadow-[var(--shadow-panel)] hover:bg-[var(--brand-soft)]"
                >
                  <Icon name="locate-fixed" size={16} />
                </button>
              </div>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-testid="map-nav-toggle"
              onClick={() => {
                const offen = !navOpen;
                setNavOpen(offen);
                onNavOpenChange?.(offen);
              }}
              aria-expanded={navOpen}
              aria-controls="map-nav-actions"
              aria-label={t(navOpen ? "map.controlsHide" : "map.controlsShow")}
              title={t(navOpen ? "map.controlsHide" : "map.controlsShow")}
              className={cn(
                "pointer-events-auto flex size-10 md:size-8 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--line)] shadow-[var(--shadow-panel)]",
                navOpen
                  ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                  : "bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]",
              )}
            >
              <Icon name={navOpen ? "x" : "locate-fixed"} size={16} />
            </button>
          </div>

          {/*
          Die Karte steht im DOM NACH dem Inhalt, obwohl sie optisch dahinter
          liegt (z-0 gegen z-10). Grund: die Tastatur lief erst durch die
          Kartenfläche und vier Kartenknöpfe, bevor sie „Start" erreichte
          (gemessen 07.12.). Wer nichts sieht, soll nicht erst an der Karte
          vorbei. Optisch ändert die Reihenfolge nichts — beide Ebenen sind
          absolut positioniert.
        */}
          <div className="absolute inset-0 z-0">{map}</div>
        </main>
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
