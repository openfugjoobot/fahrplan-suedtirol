"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/i18n/provider";

const DISMISS_KEY = "fahrplan:install-hint";
/** Nach dem Wegtippen erst in einem Monat wieder zeigen. */
const DISMISS_DAYS = 30;
/** Kurz warten: erst die Seite, dann der Hinweis. */
const DELAY_MS = 3000;

/** Läuft die App schon als installierte App? */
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
 * Kein eigener Installationsdialog.
 *
 * Wo der Browser die Installation anbietet (Chrome, Edge, Android), zeigen wir
 * NICHTS: er zeigt seinen eigenen Hinweis, den die Leute kennen. Dafür darf das
 * `beforeinstallprompt`-Ereignis NICHT mit `preventDefault` abgefangen werden,
 * sonst bleibt der Systemhinweis aus.
 *
 * Einzige Ausnahme ist iOS: Safari feuert dieses Ereignis gar nicht, dort gibt
 * es keinen Systemweg. Deshalb ein leiser Streifen unter der Kopfzeile, einmal,
 * wegtippbar, danach einen Monat Ruhe. Sonst wüssten iPhone-Nutzer nichts von
 * „Teilen → Zum Home-Bildschirm".
 */
export function InstallPrompt() {
  const t = useT();
  const [zeigen, setZeigen] = useState(false);

  useEffect(() => {
    if (!isIos() || isStandalone() || dismissedRecently()) return;
    const timer = window.setTimeout(() => setZeigen(true), DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const wegtippen = () => {
    setZeigen(false);
    merken();
  };

  if (!zeigen) return null;

  return (
    <div
      data-testid="ios-install-hint"
      className="flex items-center gap-2 border-b border-[var(--line)] bg-[var(--brand-soft)] px-3 py-1.5 text-[12px] text-[var(--brand-strong)]"
    >
      <Icon name="arrow-down" size={14} />
      <span className="min-w-0 flex-1">{t("pwa.iosHint")}</span>
      <button
        type="button"
        onClick={wegtippen}
        aria-label={t("pwa.close")}
        className="grid size-6 shrink-0 place-items-center rounded-full hover:bg-[var(--surface)]"
      >
        <Icon name="x" size={13} />
      </button>
    </div>
  );
}

/**
 * Registriert den Service Worker. Ohne ihn bietet Chrome die Installation gar
 * nicht an: der Systemhinweis käme dann nie.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    // Nur im Produktionsbetrieb: im Dev-Server stört ein Worker beim Laden.
    if (process.env.NODE_ENV !== "production") return;
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      /* Installation bleibt möglich, nur ohne Hinweis des Browsers */
    });
  }, []);
  return null;
}
