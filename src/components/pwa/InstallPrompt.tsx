"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/i18n/provider";

/** Der Browser bietet die Installation an (Chrome/Edge/Android). */
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "fahrplan:install-hint";
/** Nach dem Wegtippen erst in einer Woche wieder fragen. */
const DISMISS_DAYS = 7;

/** Laeuft die App schon als installierte App? */
function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // iOS meldet es nicht über display-mode.
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function dismissedRecently(): boolean {
  try {
    const wert = window.localStorage.getItem(DISMISS_KEY);
    if (!wert) return false;
    const zeit = Number(wert);
    if (!Number.isFinite(zeit)) return true;
    return Date.now() - zeit < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    // Kein Speicher (privater Modus): lieber nicht fragen als bei jedem Aufruf.
    return true;
  }
}

function merken() {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    /* egal */
  }
}

/** iOS kann die Installation nicht programmatisch anstoßen. */
function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ipadOs = /Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  return /iPhone|iPad|iPod/.test(ua) || ipadOs;
}

/**
 * Installations-Hinweis als Pill in der Kopfzeile — wie bei X oder Facebook,
 * statt als schwebende Karte ueber der Karte.
 *
 * Steht in der Zeile der uebrigen Kopfzeilen-Knoepfe (gleiche Hoehe, gleiche
 * Form), taucht einmalig auf und laesst sich wegtippen; danach ist eine Woche
 * Ruhe. Auf iOS gibt es kein `beforeinstallprompt` — dort oeffnet der Knopf
 * die Anleitung („Teilen → Zum Home-Bildschirm").
 */
export function InstallPrompt() {
  const t = useT();
  const [angebot, setAngebot] = useState<InstallEvent | null>(null);
  const [sichtbar, setSichtbar] = useState(false);
  const [anleitung, setAnleitung] = useState(false);

  useEffect(() => {
    if (isStandalone() || dismissedRecently()) return;

    const onPrompt = (event: Event) => {
      // Ohne `preventDefault` zeigt Chrome seinen eigenen Mini-Hinweis.
      event.preventDefault();
      setAngebot(event as InstallEvent);
      setSichtbar(true);
    };
    const onInstalled = () => {
      setSichtbar(false);
      setAngebot(null);
      setAnleitung(false);
      merken();
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    // iOS: kein Ereignis, aber der Weg ueber „Teilen" funktioniert trotzdem.
    const timer = isIos()
      ? window.setTimeout(() => {
          setSichtbar(true);
          setAnleitung(true);
        }, 2500)
      : undefined;

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const wegtippen = () => {
    setSichtbar(false);
    setAnleitung(false);
    merken();
  };

  const installieren = async () => {
    if (!angebot) {
      // Ohne Angebot (iOS) die Anleitung zeigen statt nichts zu tun.
      setAnleitung(true);
      return;
    }
    await angebot.prompt();
    const wahl = await angebot.userChoice;
    if (wahl?.outcome === "accepted") setSichtbar(false);
    else wegtippen();
  };

  if (!sichtbar) return null;

  return (
    <div className="relative order-0">
      <div className="flex items-center gap-0.5 rounded-[var(--radius-pill)] bg-[var(--brand-soft)] pl-1">
        <button
          type="button"
          onClick={() => void installieren()}
          aria-label={t("pwa.title")}
          title={t("pwa.title")}
          className="flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] px-2 text-[14px] font-semibold text-[var(--brand-strong)] hover:bg-[var(--brand-soft)]"
        >
          <Icon name="arrow-down" size={16} />
          <span className="hidden md:inline">{t("pwa.install")}</span>
        </button>
        {/* Wegtippen: der Hinweis kommt fruehestens in einer Woche wieder. */}
        <button
          type="button"
          onClick={wegtippen}
          aria-label={t("pwa.close")}
          className="grid size-7 place-items-center rounded-full text-[var(--brand-strong)] hover:bg-[var(--surface)]"
        >
          <Icon name="x" size={14} />
        </button>
      </div>

      {/* iOS: Anleitung unter der Kopfzeile, weil es keinen Systemdialog gibt. */}
      {anleitung && (
        <div
          data-testid="install-hint"
          className="absolute right-0 top-full z-[1400] mt-1 w-[300px] rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)] p-3 text-left shadow-[var(--shadow-panel)]"
        >
          <p className="text-[13px] font-semibold text-[var(--ink)]">{t("pwa.title")}</p>
          <p className="mt-1 text-[12px] leading-snug text-[var(--ink-muted)]">{t("pwa.iosHint")}</p>
        </div>
      )}
    </div>
  );
}

/**
 * Registriert den Service Worker. Ohne ihn bietet Chrome die Installation nicht
 * an — der Knopf oben bekaeme dann nie ein `beforeinstallprompt`.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    // Nur im Produktionsbetrieb: im Dev-Server stoert ein Worker beim Laden.
    if (process.env.NODE_ENV !== "production") return;
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      /* Installation bleibt moeglich, nur ohne Angebot des Browsers */
    });
  }, []);
  return null;
}
