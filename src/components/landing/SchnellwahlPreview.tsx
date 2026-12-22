"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { DepartureRow } from "@/components/departures/NearbyDepartures";
import { RingNode } from "@/components/search/RingNode";
import { ringLayout, STAGE_HEIGHT_CSS } from "@/components/search/ringLayout";
import { RING_NODE_BUTTON, RING_NODE_IDLE } from "@/components/search/stopNode";
import { cn } from "@/lib/cn";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { REDUCED_MOTION_QUERY } from "@/lib/motion";
import type { Locale } from "@/i18n/config";
import { useT } from "@/i18n/provider";
import type { Departure } from "@/domain/departure";
import { fetchDepartures, RING_DEMO_STOPS } from "./liveDepartures";

/** So lange steht das Licht auf einem Kreis. */
const TAKT_MS = 2400;
/** Basis-Schriftgroesse, mit der `ringLayout` rechnet (App-Standard). */
const REM_PX = 16;

interface Props {
  locale: Locale;
  /** Ziel der Lupe: die Auskunft in dieser Sprache. */
  appHref: string;
}

/**
 * Die Schnellwahl als Vorschau.
 *
 * Keine Nachbildung der Optik: die Kreise sind `RingNode` und der Ring steht
 * auf `ringLayout` — dieselben Bausteine und dieselbe Rechnung wie in der
 * Auskunft, nur mit fuenf festen Halten statt der Favoriten des Geraets.
 * Die Lupe fuehrt in die Auskunft (dort oeffnet sie wirklich das Suchfeld).
 *
 * „Bewegung reduzieren": kein Takt, der erste Kreis bleibt markiert.
 */
export function SchnellwahlPreview({ locale, appHref }: Props) {
  const t = useT();
  const reduzieren = useMediaQuery(REDUCED_MOTION_QUERY);
  const [aktiv, setAktiv] = useState(0);
  const [offen, setOffen] = useState<number | null>(null);
  const [zeilen, setZeilen] = useState<Departure[] | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState(false);
  const [stageSize, setStageSize] = useState(0);
  const [labelHoehe, setLabelHoehe] = useState(0);
  /** Namen aus EFA je Halt — sprachrichtig, nie aus einer eigenen Tabelle. */
  const [namen, setNamen] = useState<Record<string, string>>({});
  const stageRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const schliessenRef = useRef<HTMLButtonElement>(null);
  const zuletztGeoeffnet = useRef<number | null>(null);

  /* Die Buehne wird gemessen, bevor der Ring steht — wie in der App. */
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const messen = () => setStageSize(el.getBoundingClientRect().width);
    messen();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", messen);
      return () => window.removeEventListener("resize", messen);
    }
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(el);
    return () => beobachter.disconnect();
  }, []);

  const layout = useMemo(
    () =>
      ringLayout({
        stops: RING_DEMO_STOPS.length,
        canAdd: false,
        compact: false,
        stageSize,
        remPx: REM_PX,
        ringLabelHeightPx: labelHoehe,
        rowLabelHeightPx: 0,
      }),
    [stageSize, labelHoehe],
  );

  /*
    Die Namen der fuenf Halte kommen aus der Antwort (EFA liefert sie in der
    Sprache der Abfrage) — dieselbe Regel wie in der App, kein eigenes
    Ortsverzeichnis. Solange sie fehlen, steht die Notreserve aus der Konstante.
  */
  useEffect(() => {
    let aktuell = true;
    void Promise.allSettled(
      RING_DEMO_STOPS.map((halt) => fetchDepartures(halt.id, locale, 1)),
    ).then((ergebnisse) => {
      if (!aktuell) return;
      const neu: Record<string, string> = {};
      ergebnisse.forEach((ergebnis, i) => {
        const halt = RING_DEMO_STOPS[i];
        if (halt && ergebnis.status === "fulfilled" && ergebnis.value.stop) {
          neu[halt.id] = ergebnis.value.stop;
        }
      });
      setNamen(neu);
    });
    return () => {
      aktuell = false;
    };
  }, [locale]);

  /* Beschriftungen einmal messen: der Radius haengt davon ab (wie in der App). */
  useEffect(() => {
    if (stageSize <= 0) return;
    const el = stageRef.current;
    if (!el) return;
    const rahmen = requestAnimationFrame(() => {
      let max = 0;
      el.querySelectorAll<HTMLElement>(".ring-label").forEach((label) => {
        max = Math.max(max, label.getBoundingClientRect().height);
      });
      if (max > 0 && Math.abs(max - labelHoehe) > 1) setLabelHoehe(max);
    });
    return () => cancelAnimationFrame(rahmen);
  }, [stageSize, labelHoehe]);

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
    /* Der Fokus gehoert zurueck auf den Kreis, von dem die Vorschau kam. */
    const index = zuletztGeoeffnet.current;
    const halt = index !== null ? RING_DEMO_STOPS[index] : undefined;
    if (halt) {
      stageRef.current?.querySelector<HTMLButtonElement>(`[data-ring-id="${halt.id}"] button`)?.focus();
    }
    zuletztGeoeffnet.current = null;
  }, []);

  /* Abfahrten des gewaehlten Halts — erst beim Oeffnen, nicht vorab. */
  useEffect(() => {
    if (offen === null) return;
    const halt = RING_DEMO_STOPS[offen];
    if (!halt) return;
    let aktuell = true;
    setLaedt(true);
    setFehler(false);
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
      if (ziel.closest(".ring-node")) return;
      schliessen();
    };
    document.addEventListener("keydown", beiTaste);
    document.addEventListener("pointerdown", beiZeiger);
    return () => {
      document.removeEventListener("keydown", beiTaste);
      document.removeEventListener("pointerdown", beiZeiger);
    };
  }, [offen, schliessen]);

  const gewaehlt = offen !== null ? RING_DEMO_STOPS[offen] : null;
  const gewaehltName = gewaehlt ? namen[gewaehlt.id] ?? gewaehlt.name : null;
  const hoehe = stageSize > 0 && layout.ringHeight > 0 ? layout.ringHeight : STAGE_HEIGHT_CSS.ring;

  return (
    <div className="fp-ring" role="group" aria-label={t("landing.ringAria")}>
      <div
        ref={stageRef}
        data-layout={stageSize > 0 ? "ready" : undefined}
        className="ring-stage relative mx-auto min-h-0 w-full max-w-[380px] touch-none select-none"
        style={{ height: hoehe }}
      >
        {/* Mitte: eigener Standort — dieselbe Kugel wie in der Auskunft. */}
        <div
          className="ring-node absolute"
          style={{ left: `${layout.herePoint.x}%`, top: `${layout.herePoint.y}%` }}
          aria-hidden="true"
        >
          <span className={cn(RING_NODE_BUTTON, "size-12", RING_NODE_IDLE)}>
            <Icon name="locate-fixed" size={20} />
          </span>
          <span className="ring-label absolute left-0 top-7 w-28 -translate-x-1/2 text-center text-xs font-semibold leading-tight text-[var(--ink)]">
            {t("ring.hereLabel")}
          </span>
        </div>

        {RING_DEMO_STOPS.map((halt, i) => {
          const punkt = layout.nodePoint(i);
          const apiName = namen[halt.id];
          /* Mit EFA-Namen wird der Ort aus dem Praefix gelesen (RingNode). */
          const stop = apiName ? { ...halt, name: apiName, place: undefined } : halt;
          return (
            <RingNode
              key={halt.id}
              stop={stop}
              x={punkt.x}
              y={punkt.y}
              compact={false}
              selected={i === aktiv}
              active={false}
              source={false}
              targeting={false}
              snapped={false}
              dimmed={false}
              removing={false}
              onDown={() => undefined}
              onTap={() => oeffnen(i)}
            />
          );
        })}

        {/*
          Die Lupe: in der App oeffnet sie das Suchfeld. Auf der Landing
          fuehrt sie in die Auskunft — ein Kreis ohne Wirkung waere eine
          Sackgasse.
        */}
        <div
          className="ring-node absolute"
          style={{ left: `${layout.searchPoint.x}%`, top: `${layout.searchPoint.y}%` }}
        >
          <a
            href={appHref}
            aria-label={t("ring.search")}
            title={t("ring.search")}
            className="absolute left-0 top-0 z-20 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-dashed border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)] shadow-[var(--shadow-panel)] transition-[width,height,border-color,color,background-color] duration-[var(--motion-base)] ease-[var(--ease-out)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
          >
            <Icon name="search" size={20} />
          </a>
          <span className="ring-label absolute left-0 top-7 w-24 -translate-x-1/2 text-center text-xs font-semibold text-[var(--ink-muted)]">
            {t("ring.searchLabel")}
          </span>
        </div>
      </div>

      <p className="fp-ring__hint">{t("landing.ringHint")}</p>

      {gewaehlt ? (
        <div className="fp-ring__panel" role="dialog" aria-label={gewaehltName ?? gewaehlt.name} ref={panelRef}>
          <div className="fp-ring__panelHead">
            <p className="fp-ring__stop">{gewaehltName ?? gewaehlt.name}</p>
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
            /* Dieselben Abfahrtszeilen wie in der App (`DepartureRow`). */
            <ul className="fp-ring__rows">
              {zeilen.map((fahrt, i) => (
                <DepartureRow
                  key={`${fahrt.line}-${i}`}
                  departure={fahrt}
                  index={i}
                  compact
                  onSelect={() => {
                    window.location.href = appHref;
                  }}
                />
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
