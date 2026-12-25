"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useT } from "@/i18n/provider";
import { LOCALES, appPath, type Locale } from "@/i18n/config";
import type { MessageKey } from "@/i18n/messages";
import type { Layer } from "@/components/map/mapLayer";
import type { SearchMode } from "@/components/search/searchMode";
import { TEXT_SIZE_ORDER, type TextSize } from "@/components/shell/textSize";
import type { ThemeChoice } from "@/components/shell/theme";
import type { MessagePushState } from "@/lib/messagePush";

/*
  Einstellungen als eigenes Modul: das Menue ist der groesste zusammenhaengende
  Teil der Shell. Es bekommt einen Zustand und ruft nur Callbacks; Karte,
  Theme, Suche und Push bleiben in der App.
*/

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

/** Die drei Kartentypen — Auswahl sitzt in der Kopfzeile, nicht mehr auf der Karte. */
const MAP_LAYERS: Array<{ id: Layer; label: MessageKey; icon: IconName }> = [
  { id: "standard", label: "shell.layerStandard", icon: "map" },
  { id: "satellite", label: "shell.layerSatellite", icon: "globe" },
  { id: "contrast", label: "shell.layerContrast", icon: "contrast" },
];

export type SettingsSection =
  | "map"
  | "vehicles"
  | "push"
  | "appearance"
  | "textSize"
  | "searchMode"
  | "nearby"
  | "language"
  | null;

export interface SettingsMenuState {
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
 * Schnellwahl) statt Kaestchen.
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

/**
 * Link in der Uebersicht: derselbe Aufbau wie `SettingsRow`, aber kein Menue
 * mit Unterseite (deshalb echtes <a> statt <button> und kein `aria-haspopup`).
 * Neuer Tab, weil der Eintrag die App verlaesst — die laufende Suche bleibt
 * stehen. `browse` haelt die Landing Page auch dann, wenn das
 * neue Fenster wieder als App-Fenster laeuft (iOS) — dort wuerde
 * `AppEntryRedirect` sonst sofort zurueck in die Auskunft springen.
 */
function SettingsLinkRow({
  icon,
  label,
  ariaLabel,
  href,
}: {
  icon: IconName;
  label: string;
  /** Sagt Screenreadern den neuen Tab; der sichtbare Text nennt ihn nicht. */
  ariaLabel: string;
  href: string;
}) {
  return (
    <a
      role="menuitem"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      className="flex w-full items-center gap-2 border-t border-[var(--line)] px-3 py-2.5 text-left text-sm text-[var(--ink)] hover:bg-[var(--brand-soft)]"
    >
      <Icon name={icon} size={16} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <Icon
        name="external-link"
        size={15}
        className="shrink-0 text-[var(--ink-muted)]"
      />
    </a>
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
 * Stufe 1 nennt die beiden Bereiche mit ihrer aktuellen Wahl ("Karte:
 * Standard"), Stufe 2 die drei Moeglichkeiten mit Haken und einem Weg zurueck.
 * Vorher lagen zwei Menues nebeneinander in der Leiste, jedes mit eigenem
 * Symbol — auf dem Telefon wurde das eng.
 */
export function SettingsMenu({ state }: { state: SettingsMenuState }) {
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
        das Menue wieder — genau das passierte beim zweiten Tipp.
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
            Suchkarte. Als normaler Menuepunkt mit Wert und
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
            hier umstellen, nicht erst zurueck zur Website.
            Ein Sprachwechsel ist ein voller Seitenaufruf — der Zustand der
            Suche geht dabei ohnehin verloren.
          */}
          <SettingsRow
            icon="globe"
            label={t("shell.language")}
            value={SPRACHNAMEN[state.locale]}
            onOpen={() => state.setSection("language")}
          />
          {/*
            Zuletzt, weil es die App verlaesst: die Landing Page erklaert, was
            die App ist (Ansichten, Funktionen, Fragen). Neuer Tab, damit die
            laufende Suche stehen bleibt.
          */}
          <SettingsLinkRow
            icon="info"
            label={t("shell.about")}
            ariaLabel={t("shell.aboutNewTab")}
            href={`/${state.locale}/landing?browse=1`}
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
