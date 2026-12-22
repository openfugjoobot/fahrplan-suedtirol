"use client";

import { useCallback, useEffect, useState } from "react";
import type { Departure } from "@/domain/departure";
import type { Locale } from "@/i18n/config";
import { useT } from "@/i18n/provider";
import {
  DEMO_ROWS,
  fetchDepartures,
  LANDING_TICKER_STOP_ID,
  TICKER_LIMIT,
} from "./liveDepartures";

interface Props {
  locale: Locale;
  stopId?: string;
  /** Takt der Abfrage; im Test klein, im Betrieb 45 s. */
  pollMs?: number;
}

/** Wann ist die Ansicht „veraltet genug, um neu zu fragen"? */
const SEKUNDEN_TAKT = 1000;

/**
 * Live-Abfahrten im Hero.
 *
 * Zwei Takte: die Abfrage alle `pollMs` (nur bei sichtbarer Seite), der
 * Sekundenzaehler fuer „aktualisiert vor X s". Scheitert ein Abruf, bleiben
 * die letzten Zeilen stehen — beim allerersten Fehlschlag die markierten
 * Beispieldaten. Die Karte behaelt damit immer ihre Hoehe und sagt ehrlich,
 * woher die Zahlen stammen.
 */
export function LiveTicker({ locale, stopId = LANDING_TICKER_STOP_ID, pollMs = 45_000 }: Props) {
  const t = useT();
  const [zeilen, setZeilen] = useState<Departure[]>([]);
  const [halt, setHalt] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [sekunden, setSekunden] = useState(0);

  const laden = useCallback(async () => {
    try {
      const ergebnis = await fetchDepartures(stopId, locale, TICKER_LIMIT);
      setZeilen(ergebnis.departures.slice(0, TICKER_LIMIT));
      setHalt(ergebnis.stop);
      setDemo(false);
      setSekunden(0);
    } catch {
      setDemo(true);
      setZeilen((alte) => (alte.length > 0 ? alte : DEMO_ROWS));
      setHalt((name) => name ?? t("landing.tickerFallbackStop"));
    }
  }, [locale, stopId, t]);

  useEffect(() => {
    void laden();
    const takt = setInterval(() => {
      if (document.visibilityState !== "hidden") void laden();
    }, pollMs);
    /* Beim Zurueckkommen sofort fragen statt bis zu 45 s alte Daten zeigen. */
    const beiSichtbar = () => {
      if (document.visibilityState === "visible") void laden();
    };
    document.addEventListener("visibilitychange", beiSichtbar);
    return () => {
      clearInterval(takt);
      document.removeEventListener("visibilitychange", beiSichtbar);
    };
  }, [laden, pollMs]);

  useEffect(() => {
    const takt = setInterval(() => {
      if (document.visibilityState !== "hidden") setSekunden((n) => n + 1);
    }, SEKUNDEN_TAKT);
    return () => clearInterval(takt);
  }, []);

  return (
    <section className="fp-ticker" aria-label={t("landing.tickerAria")} data-demo={demo || undefined}>
      <header className="fp-ticker__head">
        <p className="fp-landing__tickerTitle">{t("landing.tickerTitle")}</p>
        <p className="fp-landing__tickerSub">{halt ?? " "}</p>
      </header>
      {/*
        Feste Mindesthoehe ueber CSS: zwischen erstem Bild und Daten darf der
        Hero nicht springen. Die Zeilen rollen beim Wechsel von oben ein.
      */}
      <ul className="fp-ticker__rows">
        {zeilen.map((fahrt, i) => (
          <li
            key={`${fahrt.line}-${fahrt.planned ?? ""}-${i}`}
            className="fp-ticker__row"
            data-cancelled={fahrt.cancelled || undefined}
          >
            <span className="fp-ticker__line">{fahrt.line}</span>
            <span className="fp-ticker__dest">{fahrt.destination}</span>
            <span className="fp-ticker__time">{fahrt.realtime ?? fahrt.planned ?? ""}</span>
            {fahrt.punctuality.kind === "known" && fahrt.punctuality.delayMin > 0 ? (
              <span className="fp-ticker__delay">+{fahrt.punctuality.delayMin}</span>
            ) : null}
          </li>
        ))}
      </ul>
      {demo ? (
        <p className="fp-ticker__note">
          <span className="fp-ticker__demo">{t("landing.tickerDemo")}</span>
          <span>{t("landing.tickerError")}</span>
        </p>
      ) : (
        <p className="fp-ticker__note">
          {t("landing.tickerUpdated", { s: sekunden })}
        </p>
      )}
    </section>
  );
}
