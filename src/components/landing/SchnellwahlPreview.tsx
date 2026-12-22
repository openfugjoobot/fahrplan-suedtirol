"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { REDUCED_MOTION_QUERY } from "@/lib/motion";
import type { Locale } from "@/i18n/config";
import { useT } from "@/i18n/provider";
import type { Departure } from "@/domain/departure";
import { fetchDepartures, RING_DEMO_STOPS } from "./liveDepartures";

/** So lange steht das Licht auf einem Kreis. */
const TAKT_MS = 2400;
/** Der Ring steht etwas ausserhalb der Mitte — Platz fuer den Faden. */
const RADIUS = 33;

interface Props {
  locale: Locale;
}

/**
 * Die Schnellwahl als Vorschau.
 *
 * Nachbildung, nicht die echte Komponente: der Ring der App misst die Karte,
 * haengt an Favoriten im Geraet und rechnet einen Feder-Faden in rAF. Hier
 * stehen fuenf feste Halte auf einer Kreisbahn, der Faden ist ein Pfad, und
 * das Licht wandert im Takt. Antippen holt die echten naechsten Abfahrten
 * ueber dieselbe Route wie der Live-Ticker.
 *
 * „Bewegung reduzieren": kein Takt, keine Faden-Animation — der erste Kreis
 * bleibt markiert, die Vorschau bleibt bedienbar.
 */
export function SchnellwahlPreview({ locale }: Props) {
  const t = useT();
  const reduzieren = useMediaQuery(REDUCED_MOTION_QUERY);
  const [aktiv, setAktiv] = useState(0);
  const [offen, setOffen] = useState<number | null>(null);
  const [zeilen, setZeilen] = useState<Departure[] | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const schliessenRef = useRef<HTMLButtonElement>(null);
  /** Die Knoten, um den Fokus nach dem Schliessen zurueckzugeben. */
  const knotenRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const zuletztGeoeffnet = useRef<number | null>(null);

  /* Das Licht wandert nur, solange niemand eine Vorschau geoeffnet hat. */
  useEffect(() => {
    if (reduzieren || offen !== null) return;
    const takt = setInterval(
      () => setAktiv((i) => (i + 1) % RING_DEMO_STOPS.length),
      TAKT_MS,
    );
    return () => clearInterval(takt);
  }, [reduzieren, offen]);

  const oeffnen = (index: number) => {
    zuletztGeoeffnet.current = index;
    setOffen(index);
    setZeilen(null);
    setFehler(false);
    setLaedt(true);
  };

  const schliessen = useCallback(() => {
    setOffen(null);
    /* Der Fokus gehoert zurueck auf den Kreis, von dem die Vorschau kam —
       sonst landet er nach dem Schliessen im Nichts und Tastaturnutzer
       muessen die Seite neu ablaufen. */
    const index = zuletztGeoeffnet.current;
    if (index !== null) knotenRefs.current[index]?.focus();
    zuletztGeoeffnet.current = null;
  }, []);

  /* Abfahrten des gewaehlten Halts — erst beim Oeffnen, nicht vorab. */
  useEffect(() => {
    if (offen === null) return;
    const halt = RING_DEMO_STOPS[offen];
    if (!halt) return;
    let aktuell = true;
    void fetchDepartures(halt.id, locale, 3)
      .then((ergebnis) => {
        if (!aktuell) return;
        setZeilen(ergebnis.departures.slice(0, 3));
      })
      .catch(() => {
        if (!aktuell) return;
        setFehler(true);
      })
      .finally(() => {
        if (aktuell) setLaedt(false);
      });
    return () => {
      aktuell = false;
    };
  }, [offen, locale]);

  /* Fokus in die Vorschau, Escape und ein Tipp daneben schliessen sie. */
  useEffect(() => {
    if (offen === null) return;
    schliessenRef.current?.focus();
    const beiTaste = (ereignis: KeyboardEvent) => {
      if (ereignis.key === "Escape") schliessen();
    };
    const beiZeiger = (ereignis: PointerEvent) => {
      const ziel = ereignis.target;
      if (!(ziel instanceof Element)) return;
      if (panelRef.current?.contains(ziel)) return;
      if (ziel.closest(".fp-ring__node")) return;
      schliessen();
    };
    document.addEventListener("keydown", beiTaste);
    document.addEventListener("pointerdown", beiZeiger);
    return () => {
      document.removeEventListener("keydown", beiTaste);
      document.removeEventListener("pointerdown", beiZeiger);
    };
  }, [offen, schliessen]);

  const punkte = RING_DEMO_STOPS.map((halt, i) => {
    const winkel = -90 + (i * 360) / RING_DEMO_STOPS.length;
    const bogen = (winkel * Math.PI) / 180;
    return {
      halt,
      x: 50 + Math.cos(bogen) * RADIUS,
      y: 50 + Math.sin(bogen) * RADIUS,
    };
  });

  const faden = punkte.map((p) => `${p.x},${p.y}`).join(" ") + ` ${punkte[0] ? `${punkte[0].x},${punkte[0].y}` : ""}`;
  const gewaehlt = offen !== null ? RING_DEMO_STOPS[offen] : null;

  return (
    <div className="fp-ring" role="group" aria-label={t("landing.ringAria")}>
      <div className="fp-ring__stage">
        <svg className="fp-ring__thread" viewBox="0 0 100 100" aria-hidden="true">
          <polyline points={faden} />
        </svg>
        <div className="fp-ring__center" aria-hidden="true">
          <Icon name="locate-fixed" size={20} />
        </div>
        {punkte.map(({ halt, x, y }, i) => (
          <button
            key={halt.id}
            type="button"
            className="fp-ring__node"
            ref={(el) => {
              knotenRefs.current[i] = el;
            }}
            style={{
              left: `${x}%`,
              top: `${y}%`,
            }}
            data-active={i === aktiv ? "true" : "false"}
            aria-label={halt.name}
            aria-expanded={offen === i}
            onClick={() => oeffnen(i)}
          >
            <span>{halt.name.replace("Bahnhof ", "")}</span>
          </button>
        ))}
      </div>

      <p className="fp-ring__hint">{t("landing.ringHint")}</p>

      {gewaehlt ? (
        <div
          className="fp-ring__panel"
          role="dialog"
          aria-label={gewaehlt.name}
          ref={panelRef}
        >
          <div className="fp-ring__panelHead">
            <p className="fp-ring__stop">{gewaehlt.name}</p>
            <button
              type="button"
              className="fp-ring__close"
              aria-label={t("landing.ringClose")}
              onClick={schliessen}
              ref={schliessenRef}
            >
              <Icon name="x" size={16} />
            </button>
          </div>
          {laedt ? (
            <p className="fp-ring__note">{t("landing.ringLoading")}</p>
          ) : fehler ? (
            <p className="fp-ring__note">{t("landing.ringNoRealtime")}</p>
          ) : zeilen && zeilen.length > 0 ? (
            <ul className="fp-ring__rows">
              {zeilen.map((fahrt, i) => (
                <li key={`${fahrt.line}-${i}`} className="fp-ring__row">
                  <span className="fp-ring__line">{fahrt.line}</span>
                  <span className="fp-ring__dest">{fahrt.destination}</span>
                  <span className="fp-ring__time">{fahrt.realtime ?? fahrt.planned ?? ""}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fp-ring__note">{t("landing.ringNoRealtime")}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
