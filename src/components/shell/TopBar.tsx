"use client";

import { BrandLink } from "./BrandLink";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { useLocale, useT } from "@/i18n/provider";
import { appPath } from "@/i18n/config";
import type { SettingsMenuState } from "./SettingsMenu";

/* Kopfzeile der Auskunft: Marke, Meldungen, Begleiter und Einstellungen. */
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
        Schriftgroesse, Abstand und Dunkelmodus nicht wieder auseinanderlaufen.

        Der Link fuehrt auf die AUSKUNFT derselben Sprache, nicht zurueck auf die
        Landing Page. In der App soll der Titel immer nur zum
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
            `button-name` (critical), */}
          <span className="sr-only md:not-sr-only">{t("shell.messages")}</span>
        </button>

        {/*
          Ein Einstellungs-Knopf statt zweier Menüs: Kartentyp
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
            sofort wieder — der Knopf liess sich nicht zuklappen.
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
 * Die Reihenfolge der Uebersicht: erst was die Karte zeigt (Karte, Fahrzeuge),
 * dann wie sie aussieht (Darstellung, Schriftgroesse), dann die Suche, zuletzt
 * die Sprache — der Wechsel laedt die Seite neu und gehoert ans Ende
 * (geordnet 16.12.).
 */
