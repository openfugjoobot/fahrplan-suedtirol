"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useLocale, useT } from "@/i18n/provider";
import { InstallBar, ServiceWorkerRegistrar } from "@/components/pwa/InstallPrompt";
import { THEME_KEY, type ThemeChoice } from "@/components/shell/theme";
import type { MessageKey } from "@/i18n/messages";
import type { Layer } from "@/components/map/mapLayer";

/**
 * Drei Zustaende: System (Voreinstellung), Hell, Dunkel. Geschaltet wird ueber
 * `data-theme` am <html>, damit auch die Karte und alle Sheets mitgehen.
 */
const THEME_LABEL: Record<ThemeChoice, MessageKey> = {
  system: "shell.themeSystem",
  light: "shell.themeLight",
  dark: "shell.themeDark",
};
/** Reihenfolge im Menue: System zuerst, dann Dunkel, dann Hell. */
const THEME_ORDER: ThemeChoice[] = ["system", "dark", "light"];
/** Symbol je Zustand: Bildschirm, Mond, Sonne. */
const THEME_ICON: Record<ThemeChoice, IconName> = { system: "monitor", dark: "moon", light: "sun" };

/** Medienabfrage gibt es nicht ueberall (Tests laufen in jsdom ohne sie). */
function themeMedia(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  return window.matchMedia("(prefers-color-scheme: dark)");
}

/** Ist der dunkle Satz aktiv? (Auch bei "System" entscheidet das Geraet.) */
function themeIsDark(choice: ThemeChoice): boolean {
  return choice === "dark" || (choice === "system" && (themeMedia()?.matches ?? false));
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
  const farbe = getComputedStyle(document.documentElement).getPropertyValue("--chrome-color").trim();
  if (!farbe) return;
  // Die Medien-Angaben entfernen, sonst ueberschreiben sie die Wahl aus der App.
  for (const meta of metas) meta.removeAttribute("media");
  for (const meta of metas.slice(1)) meta.remove();
  metas[0].setAttribute("content", farbe);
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
  /** Meldungen liegen als Sheet über der Suchansicht. */
  messagesOpen: boolean;
  onMessagesToggle: () => void;
  /** Warnbanner unter der Kopfzeile (oder nichts). */
  alert?: React.ReactNode;
  /** Anzahl wichtiger Meldungen (Badge an der Glocke); 0 = kein Badge. */
  alertCount?: number;
  /** The map fills the stage; panels float above it. */
  map: React.ReactNode;
  /**
   * Aktuelle Kartendrehung in Grad. Gehoert hierher, nicht in die Suchspalte:
   * der Nord-Knopf sitzt auf der Karte und muss in jeder Ansicht erreichbar
   * sein (gemeldet 30.10.).
   */
  bearing: number;
  onBearingReset: () => void;
  /**
   * Klick auf Logo/Titel. Der Aufrufer leert den Zustand der Ansicht —
   * sonst waere der Link unsichtbar wirkungslos: die App stellt Suchformular
   * und Blatter beim naechsten Render wieder her.
   */
  onBrandClick?: () => void;
  children: React.ReactNode;
}

/**
 * Marke und ein einziger Eintrag rechts: die Meldungen. Früher hing hier ein
 * Burgermenü mit Schublade und zwei Tabs („Suche", „Meldungen") — die Suche ist
 * aber die Grundansicht, und ohne Tab braucht sie keinen Eintrag. Kein eigener
 * Farbwert: alles läuft über Tokens.
 */
export function TopBar({ messagesOpen, alertCount = 0, onMessagesToggle, layer, onLayerChange, onBrandClick }: {
  messagesOpen: boolean;
  /** Zahl im Badge am Megafon: wichtige Meldungen, dauerhaft sichtbar. */
  alertCount?: number;
  onMessagesToggle: () => void;
  layer: Layer;
  onLayerChange: (layer: Layer) => void;
  /** Logo/Titel geklickt: Anzeige auf die leere Startseite zuruecksetzen. */
  onBrandClick?: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const [layersOpen, setLayersOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeChoice>("system");
  /** Tatsaechlicher Zustand — der Knopf zeigt Sonne oder Mond, auch bei "System". */
  const [darkNow, setDarkNow] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const menusRef = useRef<HTMLDivElement | null>(null);

  // Gespeicherte Wahl anwenden und dem System folgen, solange "System" gilt.
  useEffect(() => {
    const stored = (window.localStorage?.getItem(THEME_KEY) as ThemeChoice | null) ?? "system";
    setTheme(stored);
    setDarkNow(applyTheme(stored));
    const media = themeMedia();
    const onChange = () => {
      if ((window.localStorage.getItem(THEME_KEY) ?? "system") === "system") setDarkNow(applyTheme("system"));
    };
    media?.addEventListener("change", onChange);
    return () => media?.removeEventListener("change", onChange);
  }, []);

  /** Klick daneben oder Escape schliesst beide Menues. */
  useEffect(() => {
    if (!layersOpen && !themeOpen) return;
    const onDown = (event: PointerEvent) => {
      if (menusRef.current?.contains(event.target as Node)) return;
      setLayersOpen(false);
      setThemeOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setLayersOpen(false);
      setThemeOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [layersOpen, themeOpen]);

  const chooseTheme = (choice: ThemeChoice) => {
    window.localStorage?.setItem(THEME_KEY, choice);
    setTheme(choice);
    setDarkNow(applyTheme(choice));
    setThemeOpen(false);
  };
  return (
    <header className="relative z-30 flex h-[var(--bar-height-mobile)] items-center border-b border-[var(--line)] bg-[var(--surface)]/92 backdrop-blur md:h-[var(--bar-height)]">
      {/*
        Marke und Titel fuehren beide zur Startseite. `no-underline`: Links sind
        im Browser standardmaessig unterstrichen — auch im Besuchtzustand, was
        hier wie ein Fehler aussieht.
      */}
      <Link
        /* Der Marken-Link bleibt in der gewaehlten Sprache. */
        href={`/${locale}`}
        data-testid="brand"
        className="flex items-center gap-2 pl-4 pr-4 no-underline hover:no-underline md:gap-2.5 md:pl-6"
        /*
          Zusaetzlich zum Link: die Anzeige auf die leere Startseite
          zuruecksetzen. Ohne `onBrandClick` laedt der Link zwar neu, die App
          stellt aber Formular und Blaetter aus dem gespeicherten Zustand
          wieder her — der Klick haette dann keine sichtbare Wirkung.
          Kein `preventDefault`: die URL bleibt der saubere Einstieg.
        */
        onClick={() => onBrandClick?.()}
      >
        {/* Das App-Icon ist die Marke — dieselbe Datei wie Favicon/Startbildschirm. */}
        {/* Im Dunkelmodus die helle Fassung des Zeichens — sonst steht dort eine
            dunkle Kachel auf dunklem Grund. */}
        <Image
          src={darkNow ? "/icon-bright.svg" : "/icon.svg"}
          alt=""
          width={28}
          height={28}
          priority
          className="size-7 shrink-0 rounded-[var(--radius-badge)]"
        />
        <span className="font-[family-name:var(--font-display)] text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
          {/*
            Titel aus dem Sprachkatalog: im Italienischen und Englischen
            heisst die App anders. Der Trennpunkt bleibt die Marke — er wird
            hier als eigenes Zeichen gesetzt, damit er in jeder Sprache die
            Markenfarbe traegt.
          */}
          {t("app.title").split("·").map((teil, i) =>
            i === 0 ? teil : (
              <span key={i}>
                <span className="text-[var(--brand)]">·</span>
                {teil}
              </span>
            ),
          )}
        </span>
      </Link>

      <div ref={menusRef} className="ml-auto flex items-center gap-1 pr-3 md:pr-6">
        {/* Kartentyp: Auswahl oeffnet sich hier, der Karten-Overlay-Knopf ist weg. */}
        <div className="relative order-2">
          <button
            type="button"
            aria-expanded={layersOpen}
            aria-haspopup="menu"
            aria-label={t("shell.ariaMap")}
            onClick={() => {
              setThemeOpen(false);
              setLayersOpen((open) => !open);
            }}
            className={cn(
              "flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-[14px] text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]",
              layersOpen && "bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]",
            )}
          >
            {/* Symbol zeigt den aktuellen Kartentyp — wie beim Dark-Mode-Schalter. */}
            <Icon name={MAP_LAYERS.find((entry) => entry.id === layer)?.icon ?? "layers"} size={16} />
            <span className="hidden md:inline">{t("shell.map")}</span>
          </button>
          {layersOpen && (
            <div
              role="menu"
              aria-label={t("shell.ariaLayerType")}
              className="absolute right-0 top-full z-50 mt-1 w-44 overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-panel)]"
            >
              {MAP_LAYERS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={layer === entry.id}
                  onClick={() => {
                    onLayerChange(entry.id);
                    setLayersOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 px-3 py-2 text-left text-[14px] text-[var(--ink)] hover:bg-[var(--brand-soft)]",
                    layer === entry.id && "font-semibold text-[var(--brand-strong)]",
                  )}
                >
                  <Icon name={entry.icon} size={16} />
                  {t(entry.label)}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          aria-expanded={messagesOpen}
          /*
            KEIN `aria-label` hier. WCAG 2.5.3 (`label-content-name-mismatch`)
            verlangt, dass der sichtbare Text im zugaenglichen Namen vorkommt.
            Mit eigenem Namen und einem Zaehler daneben scheiterten beide
            Varianten: Zaehler mit `aria-hidden` (Zahl fehlte im Namen) und
            Zaehler mit eigenem Label (axe ordnete die Zahl dem Knopf nicht zu).
            Ohne `aria-label` ist der Inhalt der Name — er besteht aus Zaehler
            und „Meldungen", also genau dem, was dasteht. Der Zaehler selbst
            traegt fuer Screenreader den Satz „N neue Meldungen".
          */
          style={{ order: 1 }}
          onClick={onMessagesToggle}
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-[14px] text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]",
            messagesOpen && "bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]",
          )}
        >
          <Icon name="megaphone" size={16} />
          {/*
            Zaehler statt Punkt: die Zahl sagt, wie viel zu lesen ist. Bleibt
            stehen, solange wichtige Meldungen aktiv sind — unabhaengig davon,
            ob das Banner weggetippt wurde.
          */}
          {alertCount > 0 ? (
            <span
              data-testid="messages-badge"
              /* Hoerbarer Satz statt nackter Ziffer — und der Grund, warum der
                 Knopf keinen eigenen Namen braucht (siehe oben). */
              aria-label={t("shell.badgeCount", { count: alertCount > 9 ? "9+" : String(alertCount) })}
              className="grid min-w-4 place-items-center rounded-full bg-[var(--delay)] px-1 text-[10px] font-bold leading-4 text-[var(--on-delay)] tabular"
            >
              {alertCount > 9 ? "9+" : alertCount}
            </span>
          ) : null}
          <span className="hidden md:inline">{t("shell.messages")}</span>
        </button>
        {/* Ganz rechts: Hell / System / Dunkel. */}
        <div className="relative" style={{ order: 3 }}>
          <button
            type="button"
            aria-expanded={themeOpen}
            aria-haspopup="menu"
            // Sichtbarer Text ist "Dark Mode"; der Name nennt zusaetzlich den
            // Zustand (WCAG 2.5.3: sichtbarer Text muss im Namen stecken).
            aria-label={t("shell.themeAria", { state: t(THEME_LABEL[theme]) })}
            onClick={() => {
              setLayersOpen(false);
              setThemeOpen((open) => !open);
            }}
            className={cn(
              "flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-[14px] text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]",
              themeOpen && "bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]",
            )}
          >
            {/* Sonne oder Mond — der Zustand, nicht die Einstellung. */}
            <Icon name={darkNow ? "moon" : "sun"} size={16} />
            <span className="hidden md:inline">{t("shell.theme")}</span>
          </button>
          {themeOpen && (
            <div
              role="menu"
              aria-label={t("shell.ariaAppearance")}
              className="absolute right-0 top-full z-50 mt-1 w-40 overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-panel)]"
            >
              {THEME_ORDER.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  role="menuitemradio"
                  aria-checked={theme === choice}
                  onClick={() => chooseTheme(choice)}
                  className={cn(
                    "flex w-full items-center gap-2 px-3 py-2 text-left text-[14px] text-[var(--ink)] hover:bg-[var(--brand-soft)]",
                    theme === choice && "font-semibold text-[var(--brand-strong)]",
                  )}
                >
                  <Icon name={THEME_ICON[choice]} size={15} />
                  {t(THEME_LABEL[choice])}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

/** Karte ist die Bühne: sie füllt den Bildschirm, Flächen schweben darüber. */
export function AppShell({
  messagesOpen,
  onMessagesToggle,
  layer,
  onLayerChange,
  alert,
  alertCount = 0,
  map,
  bearing,
  onBearingReset,
  onBrandClick,
  children,
}: AppShellProps) {
  const t = useT();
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
        el.toggleAttribute("data-fade-right", el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
      }
    };
    update();
    document.addEventListener("scroll", update, { capture: true, passive: true });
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
      {/* Registriert den Service Worker (noetig fuer das Installations-Angebot). */}
      <ServiceWorkerRegistrar />
      <TopBar
        messagesOpen={messagesOpen}
        alertCount={alertCount}
        onMessagesToggle={onMessagesToggle}
        layer={layer}
        onLayerChange={onLayerChange}
        onBrandClick={onBrandClick}
      />

      {/* Installations-Leiste direkt unter der Kopfzeile, nicht im Menue. */}
      <InstallBar />

      {/*
        Warnbanner fuer Meldungen der hoechsten Stufe (Streik, Sperre). Steht
        direkt unter der Kopfzeile, ueber der Karte — so sieht man es beim
        Oeffnen, ohne den Weg in den Fahrplan zu blockieren.
      */}
      {alert}

      <main className="relative flex-1 overflow-hidden">
        <div className="absolute inset-0 z-0">{map}</div>
        {/*
          Der Inhalt liegt über der Karte und ist standardmäßig klickdurchlässig.
          Nur echte Flächen (`[data-map-overlay]`) fangen Klicks ab — sonst
          deckt die Overlay-Ebene die ganze Karte ab und Leaflet bekommt nichts
          mehr: die Karte lässt sich dann weder ziehen noch antippen.
        */}
        <div className="pointer-events-none absolute inset-0 z-10 [&_[data-map-overlay]]:pointer-events-auto">
          {children}
        </div>
          {/*
            Nach Norden ausrichten: fest unten rechts auf der Karte, auf
            Desktop und Mobil an derselben Stelle (gemeldet 30.10.).

            Vorher hing der Knopf unter der Suchkarte (`mt-2` in der
            Spalte) — mobil an die Maske gebunden, die sich ein- und
            ausklappt, und auf dem Desktop ueber dem Blatt. Hier liegt er
            in der Overlay-Ebene der Karte: absolut, `pointer-events-none`
            aussen, nur der Knopf selbst klickbar.
          */}
          {/*
            Ueber beiden Karten-Bedienelementen, mit demselben Abstand, den
            Massstab und Attributionsleiste zueinander haben.

            Gemessen (30.10., 1440x900): Attribut 866–890, Massstab 824–846 —
            20 px zwischen Oberkante Attribut und Unterkante Massstab. Der
            Knopf (36 px) steht darum bei `bottom: 846 + 20 + 10` (= 876 bzw.
            10 unten), damit die Luecke zwischen Knopf und Massstab dieselben
            20 px hat. `10` statt `12`: der Kartenrand rechts liegt bei 12,
            der Knopf soll buendig mit dem Massstab abschliessen.
          */}
          <div
            className="pointer-events-none absolute z-0 flex justify-end"
            style={{ right: 12, bottom: 96 }}
          >
            <button
              type="button"
              onClick={onBearingReset}
              aria-label={t("map.north")}
              title={t("map.north")}
              className="pointer-events-auto flex size-9 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)] shadow-[var(--shadow-panel)] hover:bg-[var(--brand-soft)]"
            >
              {/*
                Nadel als SVG: zeigt nach oben = Norden. Der ganze Knopf
                dreht mit, damit die Abweichung sichtbar ist.
              */}
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                aria-hidden="true"
                style={{ transform: `rotate(${-bearing}deg)` }}
              >
                <path d="M12 2 16 13 12 11 8 13z" fill="currentColor" />
              </svg>
            </button>
          </div>

      </main>
    </div>
  );
}
