"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { TrafficMessage } from "@/domain/message";
import { localNow } from "@/lib/zone";
import { MAP_OVERLAY } from "@/lib/sheetMarkers";
import { STORAGE_KEYS, getStoredItem, setStoredItem } from "@/lib/storageKeys";

const SEEN_KEY = STORAGE_KEYS.alertSeen;

/**
 * Haben wir diese Meldung heute schon gezeigt?
 *
 * Der Schluessel ist Datum + Meldungs-ID: eine neue Meldung erscheint sofort,
 * dieselbe erst wieder am naechsten Tag. So nervt ein laufender Streik nicht
 * bei jedem Start, aber ein neuer Hinweis geht nicht unter.
 */
/*
  GESPEICHERT WIRD EINE LISTE, nicht ein einzelner Wert: vorher ueberschrieb
  jede neue Meldung die vorige, und beim Neuladen kamen alle zurueck.
  Aufbau: {"2026-10-27": ["23251_STA", "23224_STA"]}
*/
type Gesehen = Record<string, string[]>;

function lies(): Gesehen {
  try {
    return JSON.parse(getStoredItem(SEEN_KEY) || "{}") as Gesehen;
  } catch {
    return {};
  }
}

function schonGesehen(id: string): boolean {
  if (typeof window === "undefined") return true;
  const heute = localNow().date;
  return (lies()[heute] ?? []).includes(id);
}

function merken(ids: string[]): void {
  if (typeof window === "undefined") return;
  const heute = localNow().date;
  const alle = lies();
  /* Nur den heutigen Tag behalten — aeltere Eintraege wachsen sonst ewig. */
  const liste = new Set([...(alle[heute] ?? []), ...ids]);
  setStoredItem(SEEN_KEY, JSON.stringify({ [heute]: [...liste] }));
}

interface Props {
  /** Alle Meldungen; das Banner zeigt alle der hoechsten Stufe. */
  messages: TrafficMessage[];
  /** Banner angetippt: Meldungs-Sheet oeffnen. */
  onOpen: () => void;
}

/**
 * Warnbanner beim Start: nur Meldungen der hoechsten Stufe (`veryHigh`) —
 * Streiks, Sperren, grossflaechige Ausfaelle.
 *
 * Bewusst ein Band unter der Kopfzeile statt eines Dialogs: es soll auffallen,
 * aber nicht den Weg in den Fahrplan blockieren. Ein X blendet es fuer den
 * Rest des Tages aus.
 */
export function AlertBanner({ messages, onOpen }: Props) {
  const t = useT();
  /* Erst nach dem Mounten entscheiden — Server-Rendering kennt kein localStorage. */
  const [bereit, setBereit] = useState(false);
  /* Welche Meldungen sind in DIESER Sitzung weggetippt (je ID). */
  const [weggetippt, setWeggetippt] = useState<string[]>([]);
  const ref = useRef<HTMLDivElement | null>(null);

  /*
    Hoehe als CSS-Variable: die mobilen Sheets rechnen mit `--banner-h`, damit
    ein offenes Sheet nicht unter dem Banner beginnt.
  */
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const setze = () =>
      document.documentElement.style.setProperty("--banner-h", `${Math.round(el.getBoundingClientRect().height)}px`);
    setze();
    const observer = new ResizeObserver(setze);
    observer.observe(el);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--banner-h");
    };
  }, []);

  /*
    ALLE Meldungen der hoechsten Stufe, nicht nur die erste: heute sind es
    zwei verschiedene Streiks an zwei Tagen — nur einen zu zeigen versteckt
    eine echte Warnung.
  */
  const wichtige = messages
    /*
      Nur, was der Absender selbst als Banner markiert (`bannerInfo`) UND was
      die hoechste Stufe hat. Allein auf `priority` zu filtern holte auch
      gewoehnliche Linienmeldungen ins Band (27.10.: „Zugausfaelle").
    */
    .filter((message) => message.priority === "veryHigh" && message.type === "bannerInfo")
    .sort((a, b) => (b.validFrom ?? "").localeCompare(a.validFrom ?? ""));

  useEffect(() => {
    setBereit(true);
  }, []);

  /* Sichtbar: weder heute schon gesehen noch in dieser Sitzung weggetippt. */
  const sichtbar = wichtige.filter(
    (m) => !weggetippt.includes(m.id) && !schonGesehen(m.id),
  );

  if (!bereit || sichtbar.length === 0) return null;

  /* Der Betreff darf drei Zeilen fuellen; gekuerzt wird erst bei 140 Zeichen. */
  const kurz = (text: string) =>
    text.length > 140 ? `${text.slice(0, 138).trimEnd()}…` : text;

  return (
    <div
      ref={ref}
      data-testid="alert-banner"
      /*
        Live-Region: das Band erscheint erst nach dem Mounten (Server kennt
        kein localStorage). Ohne `role="status"` bekommen Screenreader von
        einer Streik-/Sperrmeldung nichts mit, wenn sie nicht hinnavigieren.
      */
      role="status"
      aria-live="polite"
      {...{ [MAP_OVERLAY]: "" }}
      className="pointer-events-auto border-b border-[var(--delay)]/30 bg-[var(--delay)]/10 text-sm text-[var(--ink)]"
    >
      {sichtbar.map((meldung, i) => (
        <div
          key={meldung.id}
          className={cn(
            "flex items-start gap-2.5 px-3 py-2",
            /* Mehrere Meldungen: duenne Linie dazwischen, kein doppelter Rand. */
            i > 0 && "border-t border-[var(--delay)]/20",
          )}
        >
          <span className="mt-0.5 shrink-0 text-[var(--delay)]" aria-hidden="true">
            <Icon name="triangle-alert" size={16} />
          </span>
          <button
            type="button"
            onClick={() => {
              merken([meldung.id]);
              setWeggetippt((liste) => [...liste, meldung.id]);
              onOpen();
            }}
            className="min-w-0 flex-1 text-left"
          >
            <span className="block font-semibold leading-snug">{kurz(meldung.subject)}</span>
            <span className="mt-0.5 block text-xs text-[var(--ink-muted)]">
              {t("alert.more")}
            </span>
          </button>
          <button
            type="button"
            aria-label={t("alert.dismiss")}
            onClick={() => {
              /* Nur DIESEN Streifen ausblenden, die anderen bleiben. */
              merken([meldung.id]);
              setWeggetippt((liste) => [...liste, meldung.id]);
            }}
            className="grid size-11 md:size-7 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--surface)]"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
