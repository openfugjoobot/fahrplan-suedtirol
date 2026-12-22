"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { useT } from "@/i18n/provider";
import {
  INSTALL_AVAILABLE_EVENT,
  INSTALL_DONE_EVENT,
  INSTALL_EVENT_GLOBAL,
} from "@/components/pwa/capture";
import {
  dismissInstallHint,
  dismissedRecently,
  istInstalliert,
  merkeInstalliert,
} from "@/components/pwa/installState";

/** Der Browser bietet die Installation an (Chrome, Edge, Android). */
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** iOS kann die Installation nicht programmatisch anstoßen. */
function navigatorIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ipadOs = /Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  return /iPhone|iPad|iPod/.test(ua) || ipadOs;
}

/**
 * Leiste unter der Kopfzeile: „Als App installieren".
 *
 * Sitzt bewusst dort und nicht in einem Menü: man sieht sie, ohne zu suchen.
 * Die Aktion richtet sich danach, was möglich ist:
 * - Angebot des Browsers vorhanden (`beforeinstallprompt`, im Layout früh
 *   abgegriffen): ein Klick öffnet den Systemdialog.
 * - iOS: Hinweis auf den Teilen-Weg, weil es dort keinen Dialog gibt.
 * - Alle übrigen (Firefox, Safari am Rechner, Chrome vor dem Angebot): Hinweis
 *   auf das Browsermenü.
 * Verschwindet in einer installierten App, und ein X rechts schafft eine Woche
 * Ruhe. Ohne X würde die Leiste bei jedem Aufruf stehen bleiben.
 */
export function InstallBar() {
  const t = useT();
  const [angebot, setAngebot] = useState<InstallEvent | null>(null);
  /*
    Standardmaessig AUS (Wunsch 31.10.): beim ersten Start soll zuerst die Karte
    da sein, keine Leiste. Erst nach rund einer Minute — wer bis dahin bleibt,
    hat Interesse an der App — erscheint der Hinweis. Wer sie schon im Browser
    installiert hat oder sie weggeklickt hat, sieht sie nie.
  */
  const [weg, setWeg] = useState(true);
  const [reif, setReif] = useState(false);

  /** Nachlauf der Leiste. Eine Zahl, damit sich Tests/Anpassungen leicht tun. */
  const ANZEIGE_NACH_MS = 60_000;

  useEffect(() => {
    const timer = window.setTimeout(() => setReif(true), ANZEIGE_NACH_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (
      istInstalliert() ||
      dismissedRecently() ||
      new URLSearchParams(window.location.search).has("nobanner")
    ) {
      setWeg(true);
      return;
    }
    /* Nicht mehr gebraucht: die Leiste ist bereit, sobald die Minute um ist. */
    setWeg(false);

    /*
      Das Ereignis wird schon im Layout abgegriffen (Inline-Skript). Es kann
      feuern, bevor diese Komponente lebt; hier wird nur nachgesehen, was
      bereits vorliegt, und auf spätere Ereignisse gehört.
    */
    const uebernehmen = () => {
      const vorhanden = (window as unknown as Record<string, unknown>)[INSTALL_EVENT_GLOBAL] as
        | InstallEvent
        | undefined;
      if (vorhanden) setAngebot(vorhanden);
    };
    uebernehmen();
    window.addEventListener(INSTALL_AVAILABLE_EVENT, uebernehmen);
    window.addEventListener(INSTALL_DONE_EVENT, () => {
      // Auch hier merken: sonst kommt die Leiste im Browser-Tab wieder.
      merkeInstalliert();
      setAngebot(null);
      setWeg(true);
    });

    return () => {
      window.removeEventListener(INSTALL_AVAILABLE_EVENT, uebernehmen);
    };
  }, []);

  /* Vor Ablauf der Minute oder wenn abgelehnt/installiert: nichts zeigen. */
  if (!reif || weg) return null;

  /*
    Der Erklaertext bleibt jetzt IMMER stehen. Vorher verschwand er, sobald der
    Browser ein Installationsangebot meldete: dann blieb nur "Als App
    installieren" uebrig, und niemand wusste, was passieren wird.
  */
  const hinweis = navigatorIos() ? t("pwa.iosHint") : t("pwa.browserHint");

  return (
    <div
      data-testid="install-bar"
      className="flex items-center gap-2 border-b border-[var(--line)] bg-[var(--brand-soft)] px-3 py-1.5 text-xs text-[var(--brand-strong)]"
    >
      <Icon name="arrow-down" size={14} className="shrink-0" />
      <button
        type="button"
        onClick={() => {
          if (!angebot) return;
          void angebot.prompt();
        }}
        data-action={angebot ? "prompt" : "hint"}
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 text-left"
      >
        {/*
          EIN Knoten für den Hinweis: zwei Fassungen (schmal und breit) stünden
          doppelt im DOM, und ein Screenreader läse den Satz zweimal vor. Der
          Umbruch erledigt sich über `flex-wrap`.
        */}
        <span className="font-semibold">{t("pwa.menuItem")}</span>
        {hinweis ? <span>{hinweis}</span> : null}
      </button>
      <IconButton
        icon="x"
        size="xs"
        iconSize={13}
        tone="none"
        label={t("pwa.close")}
        className="hover:bg-[var(--surface)]"
        onClick={() => {
          setWeg(true);
          dismissInstallHint();
        }}
      />
    </div>
  );
}

/**
 * Registriert den Service Worker. Ohne ihn bietet der Browser die Installation
 * gar nicht an, dann bliebe die Leiste für immer beim Hinweis stehen.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    // Nur im Produktionsbetrieb: im Dev-Server stört ein Worker beim Laden.
    if (process.env.NODE_ENV !== "production") return;
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      /* Installation bleibt möglich, nur ohne Angebot des Browsers */
    });
  }, []);
  return null;
}
