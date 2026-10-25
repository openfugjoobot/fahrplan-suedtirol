"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/i18n/provider";
import {
  INSTALL_AVAILABLE_EVENT,
  INSTALL_DONE_EVENT,
  INSTALL_EVENT_GLOBAL,
} from "@/components/pwa/capture";

/** Der Browser bietet die Installation an (Chrome, Edge, Android). */
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Läuft die App schon als installierte App? */
function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // iOS meldet es nicht über display-mode.
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

/** iOS kann die Installation nicht programmatisch anstoßen. */
function navigatorIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ipadOs = /Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  return /iPhone|iPad|iPod/.test(ua) || ipadOs;
}

/**
 * Eintrag „Als App installieren" IM Menü, kein Hinweis beim Start.
 *
 * Der Eintrag ist immer da (außer in einer schon installierten App) und zeigt
 * die bestmögliche Aktion:
 * - Der Browser hat die Installation angeboten (`beforeinstallprompt`), dann
 *   öffnet ein Klick den Systemdialog. Das Ereignis wird deshalb im Layout
 *   früh abgegriffen, mit `preventDefault`; ohne das könnte unser Eintrag den
 *   Dialog nicht auslösen. Wichtig: es kann feuern, BEVOR die App geladen ist.
 * - iOS kennt keinen Dialog: dort steht der Teilen-Weg als Hinweis darunter.
 * - Alle übrigen (Firefox, Safari am Rechner, Chrome vor dem Angebot): Hinweis
 *   auf das Browsermenü.
 * Vorher war der Eintrag unsichtbar, bis das Ereignis kam, und wirkte dadurch
 * wie nicht vorhanden.
 */
export function InstallMenuItem() {
  const t = useT();
  const [angebot, setAngebot] = useState<InstallEvent | null>(null);
  const [schonDa, setSchonDa] = useState(false);

  useEffect(() => {
    if (isStandalone()) {
      setSchonDa(true);
      return;
    }

    /*
      Das Ereignis wird schon im Layout abgegriffen (Inline-Skript). Es kann
      feuern, bevor diese Komponente lebt; hier wird nur noch nachgesehen, was
      bereits vorliegt, und auf spaetere Ereignisse gehoert.
    */
    const uebernehmen = () => {
      const vorhanden = (window as unknown as Record<string, unknown>)[INSTALL_EVENT_GLOBAL] as
      | InstallEvent
      | undefined;
      if (vorhanden) setAngebot(vorhanden);
    };
    uebernehmen();
    window.addEventListener(INSTALL_AVAILABLE_EVENT, uebernehmen);
    window.addEventListener(INSTALL_DONE_EVENT, () => setAngebot(null));

    return () => {
      window.removeEventListener(INSTALL_AVAILABLE_EVENT, uebernehmen);
    };
  }, []);

  // In einer schon installierten App gibt es nichts anzubieten.
  if (schonDa) return null;

  /*
    Sonst IMMER sichtbar, mit der bestmoeglichen Aktion:
    - Angebot da: Systemdialog.
    - iOS: Teilen-Weg.
    - sonst (Firefox, Safari am Rechner, Chrome vor dem Angebot): Weg ueber das
      Browsermenue als Hinweis. Vorher blieb der Eintrag unsichtbar, bis das
      Ereignis kam, und wirkte dadurch wie nicht vorhanden.
  */
  const aktion = angebot ? "prompt" : "hint";
  const hinweis = angebot ? null : navigatorIos() ? t("pwa.iosHint") : t("pwa.browserHint");

  return (
    <>
      {/* Trennlinie: der Eintrag gehört nicht zur Darstellung, steht aber dort. */}
      <span aria-hidden className="my-1 block h-px bg-[var(--line)]" />
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          // Ohne Angebot bleibt der Hinweis stehen (anderer Browser, iOS).
          if (!angebot) return;
          void angebot.prompt();
        }}
        data-action={aktion}
        className="flex w-full items-start gap-2 px-3 py-2 text-left text-[14px] text-[var(--ink)] hover:bg-[var(--brand-soft)]"
      >
        <Icon name="arrow-down" size={16} className="mt-0.5 shrink-0 text-[var(--brand)]" />
        <span className="min-w-0 flex-1">
          <span className="block">{t("pwa.menuItem")}</span>
          {hinweis ? (
            <span className="mt-0.5 block text-[12px] leading-snug text-[var(--ink-muted)]">{hinweis}</span>
          ) : null}
        </span>
      </button>
    </>
  );
}

/**
 * Registriert den Service Worker. Ohne ihn bietet der Browser die Installation
 * gar nicht an, dann bliebe der Menüeintrag für immer unsichtbar.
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
