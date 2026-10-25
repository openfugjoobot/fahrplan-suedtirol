"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/i18n/provider";

/** Der Browser bietet die Installation an (Chrome/Edge/Android). */
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "fahrplan-install-hint";
/** Nach „Später" erst in einer Woche wieder fragen. */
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
    // Kein Speicher (private Modus): lieber nicht fragen als bei jedem Aufruf.
    return true;
  }
}

/** iOS kann die Installation nicht programmatisch anstoßen. */
function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua);
  // Auf dem iPad meldet sich Safari als "Macintosh" mit Touch.
  const ipadOs = /Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  return ios || ipadOs;
}

/**
 * Einmaliger Hinweis beim ersten Besuch: „Als App installieren?".
 *
 * Erscheint nur, wenn der Browser die Installation ueberhaupt anbietet
 * (sonst gibt es nichts anzustoßen) und die App nicht schon installiert ist.
 * „Später" merkt sich der Browser eine Woche lang — ein Hinweis, danach Ruhe.
 */
export function InstallPrompt() {
  const t = useT();
  const [angebot, setAngebot] = useState<InstallEvent | null>(null);
  const [sichtbar, setSichtbar] = useState(false);
  const [iosHinweis, setIosHinweis] = useState(false);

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
      try {
        window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
      } catch {
        /* egal */
      }
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    /*
      iOS nichts anbieten: Safari feuert `beforeinstallprompt` nicht. Dort den
      Weg über „Teilen → Zum Home-Bildschirm" zeigen — sonst passiert gar nichts.
    */
    const timer = isIos() ? window.setTimeout(() => { setIosHinweis(true); setSichtbar(true); }, 2500) : undefined;

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const schliessen = () => {
    setSichtbar(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* egal */
    }
  };

  const installieren = async () => {
    if (!angebot) return;
    await angebot.prompt();
    const wahl = await angebot.userChoice;
    if (wahl?.outcome === "accepted") {
      setSichtbar(false);
    } else {
      schliessen();
    }
  };

  if (!sichtbar) return null;

  return (
    <div
      data-testid="install-hint"
      role="dialog"
      aria-label={t("pwa.title")}
      className="pointer-events-auto fixed inset-x-2 bottom-2 z-[1400] rounded-[var(--radius-sheet)] border border-[var(--line)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sheet)] md:left-auto md:right-4 md:bottom-4 md:w-[380px]"
    >
      <div className="flex items-start gap-2.5">
        <Icon name="arrow-down" size={18} className="mt-0.5 shrink-0 text-[var(--brand)]" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-[var(--ink)]">{t("pwa.title")}</p>
          <p className="mt-0.5 text-[12px] leading-snug text-[var(--ink-muted)]">
            {iosHinweis ? t("pwa.iosHint") : t("pwa.body")}
          </p>
          <div className="mt-2.5 flex gap-2">
            {!iosHinweis && (
              <button
                type="button"
                onClick={() => void installieren()}
                className="h-9 rounded-[var(--radius-field)] bg-[var(--brand)] px-3 text-[13px] font-semibold text-[var(--on-line)]"
              >
                {t("pwa.install")}
              </button>
            )}
            <button
              type="button"
              onClick={schliessen}
              className="h-9 rounded-[var(--radius-field)] border border-[var(--line)] px-3 text-[13px] text-[var(--ink-muted)]"
            >
              {t("pwa.later")}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={schliessen}
          aria-label={t("pwa.close")}
          className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
        >
          <Icon name="x" size={16} />
        </button>
      </div>
    </div>
  );
}

/**
 * Registriert den Service Worker. Ohne ihn bietet Chrome die Installation nicht
 * an — der Hinweis oben bekaeme dann nie ein `beforeinstallprompt`.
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
