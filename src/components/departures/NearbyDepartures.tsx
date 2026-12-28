"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n/provider";
import type { Departure } from "@/domain/departure";
import type { Notice } from "@/domain/notice";
import { LineBadge } from "@/components/ui/LineBadge";
import { merkeFokusQuelle } from "@/components/ui/useDialog";
import { NoticeList, NoticeRow } from "@/components/departures/NoticeRow";
import { Icon } from "@/components/ui/Icon";
import { minutesUntil, timeDisplay } from "@/lib/timeLabel";
import { ListLoading } from "@/components/ui/ListLoading";
import { cn } from "@/lib/cn";
import { localNow } from "@/lib/zone";
import { departureKey } from "@/lib/departureKey";

/**
 * „aktualisiert vor X s" — ehrlicher als ein Spinner: die Zahl zählt sichtbar,
 * und man sieht, dass die Liste lebt und nicht eingefroren ist.
 */
function Freshness({
  updatedAt,
  isFetching,
  live,
}: {
  updatedAt: number | null;
  isFetching: boolean;
  /** Automatische Aktualisierung laeuft (Schalter im Kopf). */
  live: boolean;
}) {
  const t = useT();
  /*
    Alter der Tafel als Zustand, nicht als Rechnung im Render.

    Vorher: `tick` hochzaehlen, um ein Re-Render zu erzwingen, und darin
    `Date.now() - updatedAt` rechnen. Das ist ein unreiner Render — mit dem
    React Compiler wuerde die Anzeige einfach stehenbleiben. Jetzt rechnet der
    Takt das Alter und legt es ab; der Render liest nur noch.
  */
  const [age, setAge] = useState<number | null>(null);
  useEffect(() => {
    if (!updatedAt) {
      setAge(null);
      return;
    }
    const berechne = () => setAge(Math.max(0, Math.round((Date.now() - updatedAt) / 1000)));
    berechne();
    const timer = window.setInterval(berechne, 1000);
    return () => window.clearInterval(timer);
  }, [updatedAt]);

  if (age === null) return <span>{t("departures.loadingShort")}</span>;
  const label = age < 5
    ? t("departures.updatedJustNow")
    : t("departures.updatedAgo", { seconds: age });
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className={
          /*
            Aus: grauer Punkt. Sonst zeigt der wachsende Zaehler Aktivitaet an,
            die es nicht gibt ("die Zeit laeuft weiter").
          */
          !live
            ? "size-1.5 rounded-full bg-[var(--ink-muted)]"
            : `size-1.5 rounded-full ${isFetching ? "fp-now-dot bg-[var(--brand)]" : "bg-[var(--ok)]"}`
        }
      />
      {/*
        Der Sekundenzaehler ist eine Sichtanzeige, kein Vorlesetext: er aendert
        sich im Sekundentakt, und Screenreader lesen das fokussierte Element
        immer wieder vor („vor 1 s", „vor 2 s", …). Vorgelesen wird nur der
        Zustand — ob automatisch aktualisiert wird, sagt der Schalter im Kopf.
      */}
      <span aria-hidden="true">{!live ? t("departures.paused", { label }) : label}</span>
      <span className="sr-only">
        {live ? t("departures.autoUpdatedAria") : t("departures.pausedAria")}
      </span>
    </span>
  );
}

/**
 * Entfernung der Haltestelle zum Suchpunkt in Metern — EFA liefert sie je
 * Haltestelle (`distance`), nicht je Abfahrt. Sie steht an der Gruppe.
 */
function groupDistance(group: NearbyGroup): number | null {
  const meters = group.departures.find((d) => typeof d.distanceMeters === "number")?.distanceMeters;
  return typeof meters === "number" && Number.isFinite(meters) ? Math.round(meters) : null;
}

/** Gehminuten zur Haltestelle (EFA `distanceTime`). */
function groupWalkMinutes(group: NearbyGroup): number | null {
  const minutes = group.departures.find((d) => typeof d.walkMinutes === "number")?.walkMinutes;
  return typeof minutes === "number" && Number.isFinite(minutes) ? Math.round(minutes) : null;
}

/**
 * Gruppen nach Entfernung: nächste Haltestelle zuerst. Gruppen ohne Angabe
 * (kommt nicht vor, aber sicher ist sicher) stehen am Ende.
 */
export function sortGroupsByDistance(groups: NearbyGroup[]): NearbyGroup[] {
  return [...groups].sort((a, b) => {
    const da = groupDistance(a);
    const db = groupDistance(b);
    if (da == null && db == null) return 0;
    if (da == null) return 1;
    if (db == null) return -1;
    return da - db;
  });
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
    new CustomEvent("fahrplan:pick-stop", { detail: { id, name: group.stopName, lon, lat } }),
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
 * chronologisch. `perStop` begrenzt die mitgeführten Einträge je Haltestelle;
 * ohne Angabe bleiben alle erhalten (für das Nachladen beim Scrollen).
 * Die Reihenfolge der Haltestellen kommt NICHT von EFA (dort stehen sie in
 * Abfahrts-Reihenfolge); sortiert wird nach Entfernung — siehe
 * `sortGroupsByDistance`.
 */
/** `perStop`: hoechstens so viele Abfahrten je Haltestelle (Default: alle). */
export function groupNearby(
  departures: Departure[],
  perStop = Number.POSITIVE_INFINITY,
  /* Beschriftung fuer Abfahrten ohne Haltestellennamen (kommt aus dem Katalog). */
  ohneName = "",
): NearbyGroup[] {
  const groups = new Map<string, Departure[]>();
  for (const departure of departures) {
    const key = departure.stopName ?? ohneName;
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

function countdownLabel(departure: Departure, t: (k: "departures.now" | "results.minutes", p?: Record<string, string | number>) => string): string | null {
  if (departure.cancelled) return null;
  if (departure.punctuality.kind !== "known") return null;
  /*
    Gegen die ERWARTETE Zeit zählen, nicht gegen die Planzeit: EFA schickt
    `countdown` zur Planzeit, dadurch stand „3 min" neben „20:36 +50".
  */
  const minutes = minutesUntil(departure.realtime ?? departure.planned);
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) return null;
  if (minutes > COUNTDOWN_LIMIT_MIN) return null;
  return minutes <= 0 ? t("departures.now") : t("results.minutes", { min: minutes });
}

function LateDelta({ minutes }: { minutes: number }) {
  const t = useT();
  /* Sichtbar nur "+50"; die Einheit kommt aus dem `sr-only`-Text daneben. */
  return (
    <span
      key={minutes}
      className="fp-late-badge inline-flex items-center rounded-[var(--radius-badge)] px-1 font-bold"
      style={{ color: "var(--delay)", background: "var(--delay-soft)" }}
    >
      <span aria-hidden="true">{minutes > 0 ? `+${minutes}` : minutes}</span>
      <span className="sr-only">
        {minutes > 0
          ? minutes === 1
            ? t("results.delayAriaOne")
            : t("results.delayAria", { min: minutes })
          : Math.abs(minutes) === 1
            ? t("punctuality.earlyAriaOne")
            : t("punctuality.earlyAria", { min: Math.abs(minutes) })}
      </span>
    </span>
  );
}

interface DepartureRowProps {
  departure: Departure;
  index: number;
  compact?: boolean;
  /** Zeile angetippt: Fahrzeugverlauf öffnen. */
  onSelect?: (departure: Departure) => void;
}

export function DepartureRow({
  departure,
  index,
  compact = false,
  onSelect,
}: DepartureRowProps) {
  const t = useT();
  const time = timeDisplay(departure.realtime, departure.planned, departure.punctuality);
  // Datum (YYYY-MM-DD); Label nur wenn nicht heute.
  const departureDate = departure.date ?? null;
  const today = localNow().date;
  const isDifferentDate = Boolean(departureDate) && departureDate !== today;
  const platform = realPlatform(departure.platform);
  const countdown = countdownLabel(departure, t);
  /*
    Der Countdown aendert sich im Minutentakt. Stand er im zugaenglichen Namen
    des Zeilenknopfs, haben Screenreader die Zeile bei jeder Aenderung erneut
    vorgelesen („5 min …", „4 min …"). Vorgelesen wird deshalb die feste
    Abfahrtszeit; der Countdown bleibt nur sichtbar.
  */
  const spokenTime = /^\d{1,2}:\d{2}$/.test(time.main)
    ? t("departures.atTime", { time: time.main })
    : time.main;

  return (
    <li>
    <button
      type="button"
      data-animate-row="departure"
      /*
        Normale Schaltflaeche: der Tipp oeffnet direkt den Verlauf. Gezogen
        wird das Sheet an der Flaeche drumherum (siehe DragSheet).
      */
      onClick={
        onSelect
          ? () => {
              merkeFokusQuelle();
              onSelect(departure);
            }
          : undefined
      }
      style={{ "--i": index } as React.CSSProperties}
      className={cn(
        "grid w-full items-center text-left leading-tight",
        // Druckrückmeldung wie in der Verbindungsliste (siehe ConnectionRow).
        "transition-transform duration-[160ms] ease-[var(--ease-out)] active:scale-[0.98]",
        compact
          ? "grid-cols-[48px_1fr_auto] gap-x-1.5 px-2.5 py-0.5"
          : "grid-cols-[64px_1fr_auto] gap-x-3 px-4 py-2",
      )}
    >
      <div className="text-right">
        {isDifferentDate && departureDate && (
          <span className="text-xs font-medium text-[var(--delay)] mb-0.5">
            {t("detail.onOtherDay", { date: departureDate.split("-").slice(1).reverse().join(".") })}
          </span>
        )}
        <p
          className={cn(
            "whitespace-nowrap font-bold leading-none tabular text-[var(--ink)]",
            compact ? "text-sm" : "text-base",
            departure.cancelled && "line-through",
          )}
        >
          <span aria-hidden="true">{countdown ?? time.main}</span>
          <span className="sr-only">{spokenTime}</span>
        </p>
        {departure.cancelled ? (
          /*
            Ausfall als Chip, nicht als 10-px-Zeile: Es ist die wichtigste
            Information der Liste und hatte die kleinste Schrift. Fläche + Schriftfarbe kommen aus Tokens, damit beide
            Themes stimmen.
          */
          <p
            /* Kein `uppercase`: „FÄLLT AUS" schrie, und die Abfahrt ist schon
               durch Farbe und Fläche markiert. */
            className="mt-1 inline-flex items-center rounded-[var(--radius-badge)] px-1.5 py-0.5 text-xs font-bold leading-none tracking-wide"
            style={{ background: "var(--cancel)", color: "var(--on-cancel)" }}
          >
            {t("departures.cancelled")}
          </p>
        ) : null}
        {!compact &&
          (time.sub === "delay" && !departure.cancelled ? (
            <p className="mt-0.5 flex items-baseline justify-end gap-1 text-xs leading-none tabular text-[var(--ink-muted)]">
              {departure.planned ? (
                <>
                  <span aria-hidden="true">{departure.planned}</span>
                  <span className="sr-only">
                    {t("departures.plannedTime", { time: departure.planned })}
                  </span>
                </>
              ) : null}
              <LateDelta minutes={time.delayMin} />
            </p>
          ) : time.sub === "punctual" && !departure.cancelled ? (
            <p className="mt-0.5 text-xs font-semibold leading-none text-[var(--ok)]">{t("punctuality.punctual")}</p>
          ) : null)}
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <LineBadge
          line={departure.line}
          product={departure.product}
          mot={departure.mot}
          icon
          compact={compact}
        />
        <span className="min-w-0 flex-1">
          <span
            className={cn("block truncate text-[var(--ink)]", compact ? "text-xs leading-tight" : "text-sm")}
          >
            {departure.destination}
          </span>
          {/*
            Schmal (Telefon): der Steig steht unter dem Ziel statt in einer
            eigenen Spalte. Vorher blieben dem Ziel nur ~92 px und „Bologna
            Centrale" wurde zu „Bologna Centr…".
          */}
          {platform ? (
            <span className="mt-0.5 block truncate text-[0.6875rem] leading-tight text-[var(--ink-muted)] sm:hidden">
              {t("departures.platform", { platform })}
            </span>
          ) : null}
        </span>
      </div>
      {platform ? (
        <span className="hidden whitespace-nowrap text-right text-xs leading-tight text-[var(--ink-muted)] sm:block">
          {t("departures.platform", { platform })}
        </span>
      ) : null}
    </button>
    </li>
  );
}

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
 * Schluessel einer Meldung: gleich = derselbe Eintrag.
 *
 * Absichtlich eine eigene Form neben `noticeKey` aus der Domaene: hier geht es
 * ums Gruppieren in der Ansicht (dieselbe Meldung haengt an mehreren
 * Abfahrten), dort um „schon gemeldet". Beide brauchen „gleich", aber nicht
 * dieselbe Grenze — 60 Zeichen trennen zwei Meldungen derselben Haltestelle
 * sicherer, und dieser Schluessel wird nie gespeichert.
 */
function noticeKey(notice: Notice): string {
  return `${notice.type ?? ""}|${notice.title}|${notice.html.slice(0, 60)}`;
}

/**
 * Meldungen, die an MEHREREN Abfahrten hängen. Sie werden einmal über der
 * Liste gezeigt statt an jeder Zeile: in Schmieden/Prags hing dieselbe Meldung
 * („Linien 442 und 443") an sechs Abfahrten und füllte die halbe Ansicht.
 * Eine Meldung, die nur an EINER Abfahrt hängt, bleibt dort — sie gehört zu
 * dieser Fahrt und wäre oben ohne Bezug.
 */
export function sharedNotices(departures: Departure[], alle = false): Notice[] {
  const zaehler = new Map<string, { notice: Notice; count: number }>();
  for (const departure of departures) {
    const gesehen = new Set<string>();
    for (const notice of departure.notices ?? []) {
      const key = noticeKey(notice);
      if (gesehen.has(key)) continue; // doppelt an derselben Fahrt zählt einmal
      gesehen.add(key);
      const eintrag = zaehler.get(key);
      if (eintrag) eintrag.count += 1;
      else zaehler.set(key, { notice, count: 1 });
    }
  }
  const alle_ = [...zaehler.values()];
  /*
    `alle`: bei EINER gewaehlten Haltestelle wandern saemtliche Meldungen nach
    oben, wie in den Verbindungsdetails. In der Umkreisliste weiterhin nur die
    geteilten, sonst haengen fremde Hinweise ohne Bezug ueber allen Haltestellen.
  */
  return (alle ? alle_ : alle_.filter((e) => e.count > 1)).map((e) => e.notice);
}

export function NearbyDepartures({
  departures,
  updatedAt = null,
  isFetching = false,
  singleStop = false,
  autoReload = true,
  onSelect,
}: {
  departures: Departure[];
  singleStop?: boolean;
  updatedAt?: number | null;
  isFetching?: boolean;
  autoReload?: boolean;
  /** Zeile angetippt: Fahrzeugverlauf öffnen. */
  onSelect?: (departure: Departure) => void;
}) {
  const t = useT();
  const groups = useMemo(
    () => sortGroupsByDistance(groupNearby(departures, Number.POSITIVE_INFINITY, t("departures.stop"))),
    [departures, t],
  );
  /*
    Meldungen, die mehrere Abfahrten betreffen, stehen einmal oben — sonst
    wiederholt sich dieselbe Zeile im ganzen Blatt.
  */
  const oben = useMemo(() => sharedNotices(departures, singleStop), [departures, singleStop]);
  const obenKeys = useMemo(() => new Set(oben.map(noticeKey)), [oben]);

  const initial = singleStop ? PER_STOP_INITIAL : PER_STOP_NEARBY;
  const [visible, setVisible] = useState<Record<string, number>>({});
  const limitFor = (stopName: string) => visible[stopName] ?? initial;

  const showMore = useCallback(
    (stopName: string) => {
      /*
        Nachladen NUR bei EINER gewaehlten Haltestelle. In der Umkreisliste
        bleiben bewusst drei Zeilen je Haltestelle — sonst verdraengt die erste
        Haltestelle alle anderen.
      */
      if (!singleStop) return;
      setVisible((current) => ({
        ...current,
        [stopName]: (current[stopName] ?? initial) + initial,
      }));
    },
    [singleStop, initial],
  );

  if (groups.length === 0 && !updatedAt) {
    return <ListLoading label={t("departures.loading")} variant="departure" rows={7} />;
  }

  if (groups.length === 0) {
    return (
      <p className="px-4 py-6 text-sm text-[var(--ink-muted)]">{t("departures.empty")}</p>
    );
  }

  return (
    /*
      Die Statuszeile („vor X s aktualisiert") steht AUSSERHALB des
      `divide-y`-Blocks: als erstes Kind bekam sie darin eine
      Trennlinie nach unten, die im Ladezustand fehlt — beim Eintreffen der
      Daten erschien dort eine Linie unter dem Zaehler. Trennlinien gibt es
      jetzt nur noch ZWISCHEN den Bloecken darunter (Meldungen, Haltestellen).
    */
    <div>
      <p className="flex items-center justify-end px-4 py-1.5 text-xs text-[var(--ink-muted)]">
        <Freshness updatedAt={updatedAt} isFetching={isFetching} live={autoReload} />
      </p>
      <div className="divide-y divide-[var(--line)]">
        {/*
          Eine Zeile für alle gemeinsamen Meldungen — kompakt, damit sie die
          Abfahrten nicht verdrängt. Aufgeklappt wie bisher.
        */}
        {oben.length > 0 && (
          <div className="border-b border-[var(--line)] bg-[var(--canvas)] px-4">
            <NoticeList notices={oben} />
          </div>
        )}
        {groups.map((group: NearbyGroup) => (
          <section key={group.stopName} aria-label={t("departures.stopAria", { name: group.stopName })}>
            {!singleStop && (
              <button
                type="button"
                onClick={() => pickStopAsStart(group)}
                className="flex w-full items-center gap-1.5 bg-[var(--canvas)] px-4 py-1.5 text-left text-xs font-semibold text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
              >
                {group.stopName}
                {(() => {
                  const meters = groupDistance(group);
                  if (meters == null) return null;
                  const minutes = groupWalkMinutes(group);
                  return (
                    <span className="font-normal tabular">
                      {meters} m
                      {minutes == null ? null : ` · ${minutes} min`}
                    </span>
                  );
                })()}
                <Icon name="arrow-up-right" size={13} />
              </button>
            )}
            <ul>
              {group.departures.slice(0, limitFor(group.stopName)).map((departure: Departure, index: number) => (
                <Fragment key={departureKey(departure)}>
                  <DepartureRow departure={departure} index={index} onSelect={onSelect} />
                  {/* Nur Meldungen, die NUR diese Fahrt betreffen — der Rest steht oben. */}
                  {(() => {
                    const eigene = (departure.notices ?? []).filter((n) => !obenKeys.has(noticeKey(n)));
                    return eigene.length ? <NoticeRow notices={eigene} /> : null;
                  })()}
                </Fragment>
              ))}
            </ul>
            {/* Nur bei einer gewaehlten Haltestelle gibt es etwas nachzuladen. */}
            {singleStop && group.departures.length > limitFor(group.stopName) ? (
              <LoadMoreSentinel onVisible={() => showMore(group.stopName)} />
            ) : null}
          </section>
        ))}
      </div>
    </div>
  );
}
