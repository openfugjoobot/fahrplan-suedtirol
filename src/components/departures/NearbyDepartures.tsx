"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Departure } from "@/domain/departure";
import { LineBadge } from "@/components/ui/LineBadge";
import { NoticeRow } from "@/components/departures/NoticeRow";
import { Icon } from "@/components/ui/Icon";
import { timeDisplay } from "@/lib/timeLabel";
import { ListLoading } from "@/components/ui/ListLoading";
import { cn } from "@/lib/cn";

/**
 * „aktualisiert vor X s“ — ehrlicher als ein Spinner: die Zahl zählt sichtbar,
 * und man sieht, dass die Liste lebt und nicht eingefroren ist.
 */
function Freshness({ updatedAt, isFetching }: { updatedAt: number | null; isFetching: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!updatedAt) return <span>lädt…</span>;
  const age = Math.max(0, Math.round((Date.now() - updatedAt) / 1000));
  const label = age < 5 ? "gerade aktualisiert" : `vor ${age} s aktualisiert`;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className={`size-1.5 rounded-full ${isFetching ? "fp-now-dot bg-[var(--brand)]" : "bg-[var(--ok)]"}`}
      />
      {label}
    </span>
  );
}

export interface NearbyGroup {
  stopName: string;
  departures: Departure[];
}

/**
 * Haltestelle der Gruppe als Start setzen. Koordinate und ID kommen aus den
 * Abfahrtsdaten (die Umkreissuche liefert beides je Eintrag mit). Der Weg geht
 * ueber ein Ereignis, damit die Liste nichts ueber das Formular wissen muss.
 */
function pickStopAsStart(group: NearbyGroup): void {
  const first = group.departures[0];
  const coords = first?.stopCoords;
  const id = first?.stopId;
  if (!coords || !id) return;
  const [lon, lat] = coords.split(",").map(Number);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
  document.dispatchEvent(
    new CustomEvent("sta:pick-stop", { detail: { id, name: group.stopName, lon, lat } }),
  );
}

/**
 * Anfangs sichtbare Abfahrten pro Haltestelle. Der Rest kommt beim Scrollen
 * nach — so bleibt die Liste beim Öffnen kurz und man sieht mehrere
 * Haltestellen gleichzeitig.
 */
const PER_STOP_INITIAL = 10;

/**
 * Nahegelegene Haltestellen (Umkreissuche) zeigen nur drei Abfahrten je
 * Haltestelle — sonst verdrängt die nächste Haltestelle alles andere.
 * Eine bewusst gewählte Haltestelle zeigt 10, der Rest kommt beim Scrollen.
 */
const PER_STOP_NEARBY = 3;

/**
 * Abfahrten nahegelegener Haltestellen, gruppiert und (innerhalb der Gruppe)
 * chronologisch. Die Reihenfolge der Haltestellen kommt vom EFA (nächste
 * zuerst). `perStop` begrenzt die mitgeführten Einträge je Haltestelle;
 * ohne Angabe bleiben alle erhalten (für das Nachladen beim Scrollen).
 */
export function groupNearby(departures: Departure[], perStop = Number.POSITIVE_INFINITY): NearbyGroup[] {
  const groups = new Map<string, Departure[]>();
  for (const departure of departures) {
    const key = departure.stopName ?? "Haltestelle";
    const list = groups.get(key) ?? [];
    if (list.length < perStop) list.push(departure);
    groups.set(key, list);
  }
  return [...groups.entries()].map(([stopName, items]) => ({ stopName, departures: items }));
}

/**
 * Nur echte Steig-Bezeichnungen anzeigen: 1–3 Zeichen, alphanumerisch
 * („A", „2", „1A"). EFA liefert in manchen Antworten eine interne Nummer
 * („5029") statt des Steigs — die ist für Fahrgäste wertlos.
 */
function realPlatform(platform: string | null): string | null {
  const value = (platform ?? "").trim();
  if (!value) return null;
  return /^[A-Za-z0-9]{1,3}$/.test(value) ? value : null;
}

/** Countdown nur bei echter Prognose und innerhalb von 15 Minuten. */
const COUNTDOWN_LIMIT_MIN = 15;

function countdownLabel(departure: Departure): string | null {
  // Ausfall: „2 min“ waere gelogen.
  if (departure.cancelled) return null;
  if (departure.punctuality.kind !== "known") return null;
  const minutes = departure.countdownMin;
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) return null;
  if (minutes > COUNTDOWN_LIMIT_MIN) return null;
  return minutes <= 0 ? "jetzt" : `${minutes} min`;
}

/**
 * Verspätung als eigene Komponente: ändert sich die Zahl, gibt es einen
 * kurzen Hüpfer. Der Effekt hängt an `key` — neue Zahl, neues Element,
 * Animation läuft genau einmal pro Änderung.
 */
function LateDelta({ minutes }: { minutes: number }) {
  return (
    <span
      key={minutes}
      className="fp-late-badge inline-flex items-center rounded-[var(--radius-badge)] px-1 font-bold"
      style={{ color: "var(--delay)", background: "var(--delay-soft)" }}
    >
      {minutes > 0 ? `+${minutes}` : minutes}
    </span>
  );
}

/**
 * Eine Abfahrtszeile: Zeit, Linie, Ziel, Steig.
 * Abfahrten in unter einer Minute bekommen den pulsierenden „jetzt“-Punkt —
 * das ist die Information, für die man den Monitor überhaupt öffnet.
 */
export function DepartureRow({
  departure,
  index,
  compact = false,
}: {
  departure: Departure;
  index: number;
  /** Gedrängte Darstellung für enge Flächen (Karten-Popover). */
  compact?: boolean;
}) {
  const time = timeDisplay(departure.realtime, departure.planned, departure.punctuality);
  const platform = realPlatform(departure.platform);
  const countdown = countdownLabel(departure);
  return (
    <li
      data-animate-row="departure"
      /*
        KEIN `data-sheet-row`: eine Abfahrtszeile hat keine eigene Aktion.
        Damit zählt der Tipp auf die Liste als Interaktion und zieht das Sheet
        auf full (siehe DragSheet).
      */
      style={{ "--i": index } as React.CSSProperties}
      /*
        Feste Spalten: Zeit, dann EINE Spalte für Verkehrsmittel + Badge + Ziel,
        dann Steig. Vorher stand das Badge in einer eigenen 68-px-Spalte — bei
        Zügen („R 16734") wurde es dadurch umgebrochen und sah kaputt aus.
        In einer Zeile wächst die Badge-Spalte mit ihrem Inhalt, das Ziel
        beginnt trotzdem überall an derselben Kante.
        `compact`: schmalere Zeitspalte und weniger Innenabstand — für das
        Karten-Popover, wo weniger Platz ist als in der Liste.
      */
      className={cn(
        "grid items-center leading-tight",
        compact
          ? "grid-cols-[48px_1fr_auto] gap-x-1.5 px-2.5 py-0.5"
          : "grid-cols-[64px_1fr_auto] gap-x-3 px-4 py-2",
      )}
    >
      <div className="text-right">
        {/*
          Countdown ersetzt die Uhr — nur bei echter Echtzeit und innerhalb
          von 15 Minuten („5 min", „jetzt"). Ohne Prognose bleibt die Uhrzeit,
          auch wenn die Abfahrt gleich ist.
        */}
        <p
          className={cn(
            // `whitespace-nowrap`: „12 min“ darf nicht in der Zeitspalte umbrechen.
            "whitespace-nowrap font-bold leading-none tabular text-[var(--ink)]",
            compact ? "text-[13px]" : "text-[16px]",
            // Ausfall: Zeit durchgestrichen und blass — sie gilt nicht mehr.
            departure.cancelled && "line-through opacity-60",
          )}
        >
          {countdown ?? time.main}
        </p>
        {departure.cancelled ? (
          <p className="mt-0.5 text-[10px] font-bold uppercase leading-none text-[var(--cancel)]">
            fällt aus
          </p>
        ) : null}
        {/*
          Dieselbe Zeit-Regel wie Liste und Detail (lib/timeLabel).
          Kompakt (Karten-Popover): keine zweite Zeile — die Planzeit und das
          „pünktlich“ würden die Zeilenhöhe verdoppeln und werden dort nicht
          gebraucht.
        */}
        {!compact &&
          (time.sub === "delay" && !departure.cancelled ? (
            <p className="mt-0.5 flex items-baseline justify-end gap-1 text-[11px] leading-none tabular text-[var(--ink-muted)]">
              {departure.planned}
              <LateDelta minutes={time.delayMin} />
            </p>
          ) : time.sub === "punctual" && !departure.cancelled ? (
            <p className="mt-0.5 text-[11px] font-semibold leading-none text-[var(--ok)]">pünktlich</p>
          ) : null)}
      </div>
      {/*
        Verkehrsmittel, Badge und Ziel in EINER Zeile: das Badge bekommt genau
        so viel Platz wie nötig (`shrink-0`), das Ziel nimmt den Rest und wird
        bei Bedarf gekürzt. So bleibt lange Zugbezeichnungen wie „R 16734"
        intakt, und alle Ziele beginnen an derselben Kante.
      */}
      <div className="flex min-w-0 items-center gap-2">
        <LineBadge
          line={departure.line}
          product={departure.product}
          mot={departure.mot}
          icon
          compact={compact}
        />
        <span className={cn("min-w-0 truncate text-[var(--ink)]", compact ? "text-[12px] leading-tight" : "text-[14px]")}>
          {departure.destination}
        </span>
      </div>
      {platform ? (
        /*
          `whitespace-nowrap`: die Auto-Spalte darf nicht auf 0 px schrumpfen,
          sonst wird „Steig D" zwar gerendert, aber unsichtbar zusammengedrückt.
        */
        <span className="whitespace-nowrap text-right text-[11px] leading-tight text-[var(--ink-muted)]">
          Steig {platform}
        </span>
      ) : null}
    </li>
  );
}

/**
 * Unsichtbarer Auslöser am Gruppenende: erscheint er im Blickfeld, werden
 * weitere Abfahrten eingeblendet. `rootMargin` lädt etwas vor, damit beim
 * Weiterscrollen keine Lücke entsteht.
 */
function LoadMoreSentinel({ onVisible }: { onVisible: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onVisible();
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [onVisible]);
  return <div ref={ref} aria-hidden className="h-1" />;
}

/**
 * Abfahrten im gemeinsamen Sheet: Haltestellen im Umkreis des Startpunkts,
 * jeweils die nächsten drei Abfahrten.
 */
export function NearbyDepartures({
  departures,
  updatedAt = null,
  isFetching = false,
  singleStop = false,
  autoReload = true,
}: {
  departures: Departure[];
  /** Alle Abfahrten gehören zu einer Haltestelle: keine Gruppenköpfe. */
  singleStop?: boolean;
  /** Zeitpunkt der letzten erfolgreichen Antwort — für „vor X s aktualisiert“. */
  updatedAt?: number | null;
  /** Aktualisierung läuft gerade. */
  isFetching?: boolean;
  /** Auto-Reload alle 30s (default an). */
  autoReload?: boolean;
}) {
  const groups = useMemo(() => groupNearby(departures), [departures]);

  // Auto-Reload alle 30s
  useEffect(() => {
    if (!autoReload) return;
    const timer = window.setInterval(() => {
      window.dispatchEvent(new CustomEvent("sta:reload-departures"));
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [autoReload]);

  /*
    Sichtbare Abfahrten je Haltestelle. Beim ersten Rendern 10; erreicht der
    Scroll das Ende einer Gruppe, kommen weitere 10 dazu.
    Bei einer einzelnen Haltestelle gilt dasselbe — die API liefert bis 80,
    mehr gibt EFA nicht her.
  */
  const initial = singleStop ? PER_STOP_INITIAL : PER_STOP_NEARBY;
  const [visible, setVisible] = useState<Record<string, number>>({});
  const limitFor = (stopName: string) => visible[stopName] ?? initial;

  const showMore = useCallback(
    (stopName: string) => {
      // Bei nahen Haltestellen wächst nichts: drei Zeilen pro Haltestelle.
      if (!singleStop) return;
      setVisible((current) => ({
        ...current,
        [stopName]: (current[stopName] ?? PER_STOP_INITIAL) + PER_STOP_INITIAL,
      }));
    },
    [singleStop],
  );

  // Erste Antwort steht noch aus: Skizzenkarte, nicht „keine Abfahrten“.
  // Nur ohne Daten — beim 30-s-Refetch bleibt die Liste stehen.
  if (groups.length === 0 && !updatedAt) {
    return <ListLoading label="Abfahrten werden geladen" variant="departure" rows={7} />;
  }

  if (groups.length === 0) {
    return (
      <p className="px-4 py-6 text-[13px] text-[var(--ink-muted)]">Keine Abfahrten in der nächsten Zeit.</p>
    );
  }

  return (
    <div className="divide-y divide-[var(--line)]">
      {/* Nur die Aktualität — rechts, damit sie an derselben Kante wie die
          Steig-Angaben der Zeilen sitzt. */}
      <p className="flex items-center justify-end px-4 py-1.5 text-[11px] text-[var(--ink-muted)]">
        <Freshness updatedAt={updatedAt} isFetching={isFetching} />
      </p>
      {groups.map((group) => (
        <section key={group.stopName} aria-label={`Abfahrten ${group.stopName}`}>
          {!singleStop && (
            /*
              Ueberschrift antippen: diese Haltestelle als Start uebernehmen und
              ihre Abfahrten zeigen. Die Zeilen darunter bleiben fuer die
              Detailansicht — deshalb ist nur der Kopf die Schaltflaeche.
            */
            <button
              type="button"
              onClick={() => pickStopAsStart(group)}
              className="flex w-full items-center gap-1.5 bg-[var(--canvas)] px-4 py-1.5 text-left text-[12px] font-semibold text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
            >
              {group.stopName}
              <Icon name="arrow-up-right" size={13} />
            </button>
          )}
          <ul>
            {group.departures.slice(0, limitFor(group.stopName)).map((departure, index) => (
              <Fragment key={`${departure.line}-${departure.planned}-${index}`}>
                <DepartureRow departure={departure} index={index} />
                {/* Meldungen zu genau dieser Fahrt stehen direkt darunter. */}
                {departure.notices?.length ? <NoticeRow notices={departure.notices} /> : null}
              </Fragment>
            ))}
          </ul>
          {group.departures.length > limitFor(group.stopName) ? (
            <LoadMoreSentinel onVisible={() => showMore(group.stopName)} />
          ) : null}
        </section>
      ))}
    </div>
  );
}
