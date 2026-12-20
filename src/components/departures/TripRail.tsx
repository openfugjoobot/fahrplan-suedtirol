"use client";

import { useEffect, useRef } from "react";
import type { Departure, TripRun } from "@/domain/departure";
import type { TripStop } from "@/domain/connection";
import { LineBadge } from "@/components/ui/LineBadge";
import { Icon } from "@/components/ui/Icon";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { SEL, SHEET_HEAD } from "@/lib/sheetMarkers";
import { DeltaText } from "@/components/ui/PunctualityNote";
import { NoticeList } from "@/components/departures/NoticeRow";
import {
  PEARL_AXIS,
  PEARL_AXIS_STYLE,
  PEARL_NAME_MAIN,
  PEARL_NAME_SMALL,
  PEARL_NODE_BASE,
  PEARL_NODE_MAIN_FILLED,
  PEARL_NODE_MAIN_OPEN,
  PEARL_NODE_SMALL_FILLED,
  PEARL_NODE_SMALL_OPEN,
  PEARL_ROW,
  PEARL_TEXT_CENTER_MAIN,
  PEARL_TEXT_CENTER_SMALL,
  PEARL_TIME_MAIN,
  PEARL_TIME_SMALL,
  pearlNodeOffsetRem,
} from "@/components/ui/pearlChain";
import { minutesUntil, timeDisplay } from "@/lib/timeLabel";
import { formatDuration } from "@/lib/duration";
import { spokenDuration } from "@/components/ui/DurationText";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";

/**
 * Fahrzeugverlauf einer Abfahrt: die Halte davor und danach mit Planzeit und
 * Verspätung — dieselbe Ansicht, die man aus den Verbindungsdetails kennt.
 *
 * Die Daten liefert EFA am Ende jedes Abfahrtseintrags (`prevStopSeq` und
 * `onwardStopSeq`), aber nur wenn die Abfrage `includeCompleteStopSeq=1` setzt.
 * Ohne diese Angaben zeigt die Ansicht einen Hinweis statt einer leeren Liste.
 */
function StopRow({
  stop,
  state,
  index,
  ref,
}: {
  stop: TripStop;
  /**
   * "passed" = schon gefahren, "current" = Standort des Fahrzeugs,
   * "next" = noch kommender Halt, "destination" = Endziel der Fahrt.
   */
  state: "passed" | "current" | "next" | "destination";
  index: number;
  /** Nur der aktuelle Halt bekommt einen Ref (fuer das Scrollen ins Bild). */
  ref?: React.Ref<HTMLLIElement>;
}) {
  const t = useT();
  const blass = state === "passed";
  const ziel = state === "destination";
  const skipped = stop.skipped === true;
  /*
    Knotensprache wie in den Verbindungsdetails und auf der Karte:
    Standort = offener Marken-Ring, Endziel = gefuellter Punkt,
    Zwischenhalte = kleine gedaempfte Punkte.
  */
  const main = ziel || state === "current";
  const knoten = ziel
    ? PEARL_NODE_MAIN_FILLED
    : state === "current"
      ? PEARL_NODE_MAIN_OPEN
      : state === "passed"
        ? PEARL_NODE_SMALL_FILLED
        : PEARL_NODE_SMALL_OPEN;
  const textCenterRem = main ? PEARL_TEXT_CENTER_MAIN : PEARL_TEXT_CENTER_SMALL;
  const nodeOffsetRem = pearlNodeOffsetRem(main, main);
  return (
    <li ref={ref} data-testid={`trip-stop-${state}`} className={PEARL_ROW}>
      <div className="relative flex justify-center self-stretch">
        {/*
          Achse: laeuft ueber die ganzen Halte in Fahrtrichtung. Am Endziel
          endet sie am Knoten — sonst lugt unten ein Stummel heraus.
        */}
        <span
          aria-hidden
          className={PEARL_AXIS}
          style={
            ziel
              ? {
                  ...PEARL_AXIS_STYLE,
                  bottom: "auto",
                  height: `${textCenterRem}rem`,
                  background: "var(--brand)",
                }
              : {
                  ...PEARL_AXIS_STYLE,
                  ...(index === 0 ? { top: `${textCenterRem}rem` } : {}),
                  background: blass ? "var(--line)" : "var(--brand)",
                }
          }
        />
        <span
          className={cn(PEARL_NODE_BASE, knoten)}
          style={
            {
              zIndex: 1,
              "--i": index,
              marginTop: `${nodeOffsetRem}rem`,
              ...(ziel
                ? { backgroundColor: "var(--brand)" }
                : state === "current"
                  ? { borderColor: "var(--brand)" }
                  : {}),
            } as unknown as React.CSSProperties
          }
        />
      </div>
      <div className="min-w-0 pb-1">
        <p className={main ? PEARL_NAME_MAIN : PEARL_NAME_SMALL}>
          <span className={cn(skipped && "line-through")}>{stop.name}</span>
          {skipped ? (
            <span className="ml-1 text-[0.6875rem] font-semibold text-[var(--delay)]">
              {t("detail.skipped")}
            </span>
          ) : null}
        </p>
      </div>
      <div
        className={cn(
          main ? PEARL_TIME_MAIN : PEARL_TIME_SMALL,
          "whitespace-nowrap text-right",
          skipped && "line-through",
        )}
      >
        {stop.time ?? ""}
        {stop.delayMin != null && stop.delayMin !== 0 ? (
          <span className="ml-1">
            {/* Schon gefahren: grau statt in der Verspaetungsfarbe. */}
            <DeltaText minutes={stop.delayMin} muted={blass} />
          </span>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Unseren Halt im kompletten Verlauf finden. Zuerst ueber die ID (eindeutig),
 * sonst ueber den Namen — die Namen kommen aus derselben EFA-Quelle.
 */
function findeHalt(stops: TripStop[], departure: Departure): number {
  if (departure.stopId) {
    const treffer = stops.findIndex((stop) => stop.id === departure.stopId);
    if (treffer >= 0) return treffer;
  }
  const name = (departure.stopName ?? "").trim().toLowerCase();
  if (!name) return -1;
  return stops.findIndex((stop) => stop.name.trim().toLowerCase() === name);
}

export function TripRail({
  departure,
  run = null,
  onClose,
  onStartCompanion,
}: {
  departure: Departure;
  /**
   * Die ganze Fahrt (alle Halte + Fahrspur). Fehlt sie, zeigt die Ansicht den
   * Ausschnitt aus der Abfahrtsliste (`prevStops`/`nextStops`).
   */
  run?: TripRun | null;
  onClose: () => void;
  /** „Fahrt begleiten" fuer genau diese Abfahrt. */
  onStartCompanion?: (departure: Departure) => void;
}) {
  const t = useT();
  const canCompanion = Boolean(departure.stopId && departure.tripKey && departure.lineStateless);
  /*
    Die Liste ist lang (der halbe Fahrplan liegt davor). Beim Oeffnen soll der
    aktuelle Stand sichtbar sein — sonst sieht man nur vergangene Halte und
    weiss nicht, wo das Fahrzeug steht. Gescrollt wird der Blattinhalt selbst
    (`data-sheet-body`), nicht die Seite.
  */
  const aktuellRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    const el = aktuellRef.current;
    const scroller = el?.closest(SEL.sheetBody) as HTMLElement | null;
    if (!el || !scroller) return;
    const frame = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      const s = scroller.getBoundingClientRect();
      const versatz = r.top - s.top - (s.height - r.height) / 2;
      scroller.scrollTop = Math.max(0, scroller.scrollTop + versatz);
    });
    return () => cancelAnimationFrame(frame);
    /*
      Auch bei `run`: der komplette Verlauf kommt asynchron nach. Ohne ihn
      haette die Liste beim ersten Durchlauf nur den Ausschnitt — und der
      Standort waere nach dem Nachladen wieder aus dem Bild.
    */
  }, [departure, run]);

  /*
    Zwei Quellen: der komplette Verlauf (alle Halte, echter Endhalt, Zeiten aus
    derselben Antwort) oder der Ausschnitt aus der Abfahrtsliste. Die vollstaendige
    Liste ist eindeutig besser — sie endet an der Endstation statt irgendwo
    dazwischen, deshalb loest sie auch das fehlende Ziel.
  */
  const idx = run && run.stops.length > 0 ? findeHalt(run.stops, departure) : -1;
  const ganzeListe = idx >= 0;
  const prev = ganzeListe ? run!.stops.slice(0, idx) : (departure.prevStops ?? []);
  const next = ganzeListe ? run!.stops.slice(idx + 1) : (departure.nextStops ?? []);
  const hatVerlauf = prev.length > 0 || next.length > 0;
  /*
    Der Fahrzeugverlauf endet in EFA oft vor dem Endziel (die Liste reicht nur
    bis zum Endpunkt der Fahrt). Den Zielpunkt ergaenzen wir selbst — aber nur,
    wenn er nicht schon der letzte gelieferte Halt ist.
  */
  /*
    Vergleich ohne Schreibweisen: EFA liefert denselben Ort mal als
    „Bozen, Rittner Seilbahn" (Halt) und mal als „Bozen Rittner Seilbahn"
    (Ziel). Mit reinem includes() stand das Ziel deshalb doppelt in der Liste.
  */
  const entkernen = (wert: string) => wert.toLowerCase().replace(/[^a-zäöüß0-9]+/g, "");
  const letzter = entkernen(next[next.length - 1]?.name ?? "");
  const ziel = entkernen(departure.destination ?? "");
  const zielFehlt = Boolean(ziel) && (!letzter || (!letzter.includes(ziel) && !ziel.includes(letzter)));
  /*
    Bei der kompletten Fahrt ist der letzte Halt IMMER die Endstation — die
    Antwort reicht vom ersten bis zum letzten Halt. Beim Ausschnitt muss das
    Ziel dagegen oft noch ergaenzt werden.
  */
  const letzterIstZiel = next.length > 0 && (ganzeListe || !zielFehlt);
  const time = timeDisplay(departure.realtime, departure.planned, departure.punctuality);
  /*
    Gegen die erwartete Zeit zählen (nicht gegen `countdownMin` aus EFA, das
    zur Planzeit zählt): sonst stand „11 min" über einer Fahrt mit +50.
  */
  const bisAbfahrt = minutesUntil(departure.realtime ?? departure.planned);
  const countdown =
    departure.punctuality.kind === "known" && typeof bisAbfahrt === "number"
      ? bisAbfahrt <= 0
        ? t("departures.now")
        : bisAbfahrt < 60
          ? t("departures.inMinutes", { min: bisAbfahrt })
          : t("departures.inDuration", { duration: formatDuration(bisAbfahrt) })
      : null;
  /*
    Ab einer Stunde steht "in 1:41 h" — Screenreader lesen das als Uhrzeit.
    Nur dieser Zweig braucht einen ausgeschriebenen Text; "in 5 min" und
    "jetzt" sind schon gesprochen lesbar.
  */
  const countdownSpoken =
    countdown && departure.punctuality.kind === "known" && typeof bisAbfahrt === "number" && bisAbfahrt >= 60
      ? t("departures.inDuration", { duration: spokenDuration(t, bisAbfahrt) })
      : null;

  return (
    <Sheet
      role="dialog"
      ariaLabel={t("departures.runTitle")}
      /*
        Desktop: Hoehe ausdruecklich begrenzen. Die Kette „Wrapper mit
        max-height -> Blatt mit max-height:100 %" laeuft hier ins Leere: ein
        Prozentwert gegen einen Elternteil OHNE feste Hoehe ist unbestimmt,
        also wuchs der Verlauf unbegrenzt (gemessen 1092 px in einem 900-px-
        Fenster) und das untere Ende — ausgerechnet das Ziel — lag
        unsichtbar hinter dem Beschnitt, ohne Scrollbalken.
      */
      className="pointer-events-auto relative rounded-none md:max-h-[var(--sheet-max-desktop)] md:rounded-[var(--radius-sheet)]"
    >
      <SheetHeader className="px-4 pt-1.5 pb-2.5" {...{ [SHEET_HEAD]: "" }}>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-base font-semibold leading-tight text-[var(--ink)]">
            <LineBadge line={departure.line} product={departure.product} mot={departure.mot} icon compact />
            <span className="truncate">{departure.destination}</span>
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs leading-tight text-[var(--ink-muted)]">
            <Icon name="clock" size={12} />
            {time.main}
            {countdown ? (
              <span className="font-semibold text-[var(--brand-strong)]">
                <span aria-hidden="true">{countdown}</span>
                <span className="sr-only">{countdownSpoken ?? countdown}</span>
              </span>
            ) : null}
            {departure.platform ? <span>· {t("departures.platform", { platform: departure.platform })}</span> : null}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onStartCompanion && canCompanion ? (
            <button
              type="button"
              data-testid="trip-companion"
              onClick={() => onStartCompanion(departure)}
              aria-label={t("companion.start")}
              title={t("companion.start")}
              className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
            >
              <Icon name="route" size={17} />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("departures.runClose")}
            className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      </SheetHeader>

      {/*
        Der Body scrollt selbst und endet mit Luft zum Fensterrand.
        `--sheet-bottom-gap` (5 rem) statt der festen 4 rem: vorher lief die
        Perlenkette bis auf den Rand und die letzte Zeile klebte daran.
        `min-h-0` ist noetig, damit ein Flex-Kind ueberhaupt scrollen kann.
      */}
      <SheetBody className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3 md:max-h-[calc(var(--sheet-max-desktop)-var(--sheet-bottom-gap))]">
        {departure.notices?.length ? (
          <div className="-mx-4 -mt-3 mb-3 border-b border-[var(--line)] bg-[var(--canvas)] px-4">
            <NoticeList notices={departure.notices} />
          </div>
        ) : null}

        {hatVerlauf ? (
          <ol>
            {prev.map((stop, index) => (
              <StopRow key={`prev-${stop.name}-${index}`} stop={stop} state="passed" index={index} />
            ))}
            <StopRow
              ref={aktuellRef}
              key="current"
              stop={{
                name: departure.stopName ?? departure.destination,
                time: time.main,
                delayMin: departure.punctuality.kind === "known" ? departure.punctuality.delayMin : null,
              }}
              state="current"
              index={prev.length}
            />
            {next.map((stop, index) => {
              /*
                Endet der gelieferte Verlauf schon am Ziel, IST der letzte Halt
                das Ziel — dann gehoert er auch so gezeichnet (gefuellter
                Punkt), sonst fehlt der Zielpunkt genau bei den Fahrten, die
                bis zum Ende durchgelaufen sind.
              */
              const istZiel = letzterIstZiel && index === next.length - 1;
              return (
                <StopRow
                  key={`next-${stop.name}-${index}`}
                  stop={stop}
                  state={istZiel ? "destination" : "next"}
                  index={prev.length + 1 + index}
                />
              );
            })}
            {!ganzeListe && zielFehlt ? (
              <StopRow
                key="destination"
                stop={{ name: departure.destination, time: null, delayMin: null }}
                state="destination"
                index={prev.length + 1 + next.length}
              />
            ) : null}
          </ol>
        ) : (
          <p className="py-6 text-sm text-[var(--ink-muted)]">
            {t("departures.runEmpty")}
          </p>
        )}
      </SheetBody>
    </Sheet>
  );
}
