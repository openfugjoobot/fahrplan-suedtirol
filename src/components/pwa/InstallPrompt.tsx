"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/i18n/provider";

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
function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ipadOs = /Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  return /iPhone|iPad|iPod/.test(ua) || ipadOs;
}

/**
 * Eintrag „Als App installieren" IM Menü, kein Hinweis beim Start.
 *
 * Sichtbar ist er nur, wenn es auch etwas zu tun gibt:
 * - Der Browser hat die Installation angeboten (`beforeinstallprompt`), dann
 *   öffnet ein Klick den Systemdialog. Deshalb wird das Ereignis hier
 *   mit `preventDefault` festgehalten; ohne das könnte unser Eintrag den
 *   Dialog nicht auslösen.
 * - Oder es ist iOS, wo es keinen Dialog gibt: dann steht der Weg über
 *   „Teilen" als Text darunter.
 * Ohne beides (oder wenn die App schon installiert ist) erscheint nichts. Ein
 * Eintrag, der nichts tut, wäre schlimmer als keiner.
 */
export function InstallMenuItem() {
  const t = useT();
  const [angebot, setAngebot] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;

    const onPrompt = (event: Event) => {
      // Festhalten, damit der eigene Eintrag den Systemdialog auslösen kann.
      event.preventDefault();
      setAngebot(event as InstallEvent);
    };
    const onInstalled = () => setAngebot(null);

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (isIos()) setIos(true);

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!angebot && !ios) return null;

  return (
    <>
      {/* Trennlinie: der Eintrag gehört nicht zur Darstellung, steht aber dort. */}
      <span aria-hidden className="my-1 block h-px bg-[var(--line)]" />
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          if (!angebot) return;
          void angebot.prompt();
        }}
        /* Ohne Angebot (iOS) gibt es nichts auszulösen, dann nur die Anleitung. */
        data-action={angebot ? "prompt" : "hint"}
        className="flex w-full items-start gap-2 px-3 py-2 text-left text-[14px] text-[var(--ink)] hover:bg-[var(--brand-soft)]"
      >
        <Icon name="arrow-down" size={16} className="mt-0.5 shrink-0 text-[var(--brand)]" />
        <span className="min-w-0 flex-1">
          <span className="block">{t("pwa.menuItem")}</span>
          {!angebot && (
            <span className="mt-0.5 block text-[12px] leading-snug text-[var(--ink-muted)]">
              {t("pwa.iosHint")}
            </span>
          )}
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
