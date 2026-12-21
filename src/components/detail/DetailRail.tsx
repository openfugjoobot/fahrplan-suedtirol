"use client";

import { Fragment, useMemo, useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import { isRideLeg } from "@/domain/connection";
import { PunctualityLabel } from "@/components/ui/StatusDot";
import { LineBadge } from "@/components/ui/LineBadge";
import { Icon } from "@/components/ui/Icon";
import { motColor, motKindForLeg } from "@/components/ui/mot";
import { connectionMinutes } from "@/lib/duration";
import { DurationText } from "@/components/ui/DurationText";
import { formatPrice } from "@/hooks/useFares";
import { buildTimeline, isWalking } from "./buildTimeline";
import { ShareButton, type ShareContext } from "@/components/results/ShareButton";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import type { SheetSnap } from "@/lib/sheetGeometry";
import { SHEET_HEAD, SHEET_ROW } from "@/lib/sheetMarkers";
import { NoticeList } from "@/components/departures/NoticeRow";
import { DeltaText, PunctualityNote, type PunctualitySub } from "@/components/ui/PunctualityNote";
import { cn } from "@/lib/cn";
import { useLocale, useT } from "@/i18n/provider";
import { useIsMobile } from "@/hooks/useIsMobile";
import { localNow } from "@/lib/zone";
import {
  PEARL_AXIS,
  PEARL_AXIS_STYLE,
  PEARL_NAME_MAIN,
  PEARL_NAME_SMALL,
  PEARL_NODE_BASE,
  PEARL_NODE_INTERCHANGE,
  PEARL_NODE_MAIN_FILLED,
  PEARL_NODE_MAIN_OPEN,
  PEARL_NODE_SMALL_OPEN,
  PEARL_ROW,
  PEARL_TEXT_CENTER_MAIN,
  PEARL_TIME_MAIN,
  PEARL_TIME_SMALL,
  pearlNodeOffsetRem,
} from "@/components/ui/pearlChain";

function PlatformNote({ platform, bus = false }: { platform: string | null; bus?: boolean }) {
  const t = useT();
  if (!platform) return null;
  /*
    „Gleis" ist Bahnsprache. Ein Bussteig heisst „Steig" — in den Abfahrten
    stand das schon richtig, im Detail hiess derselbe Steig C ploetzlich
    „Gleis C" (gemessen 07.12.). Welche Gattung gilt, entscheidet die Etappe
    an diesem Halt (Zug -> Gleis, sonst Steig).
  */
  return (
    <span className="text-xs text-[var(--ink-muted)]">
      {t(bus ? "detail.platformBus" : "detail.platform", { platform })}
    </span>
  );
}

const AXIS_CLASS = PEARL_AXIS;
const AXIS_STYLE = PEARL_AXIS_STYLE;

/**
 * Linien-Hintergrund einer Etappe — dieselbe Regel wie im Fahrtabschnitt:
 * Verkehrsmittelfarbe, Fußweg gestrichelt. Damit koennen die kurzen
 * Achsen-Stuecke an einem Knoten die Farbe der anliegenden Etappe uebernehmen
 * statt in Textfarbe zu stehen (das war das schwarze Stueck in der Kette).
 */
function legLineBackground(leg: Leg): string {
  /*
    Ueber `motKindForLeg`: nur so wird der Ersatzbus erkannt — sein Code (17)
    steht VOR dem Verkehrsmittel-Code (mode.type 3 = Bus), sonst waere er blau.
  */
  const kind = motKindForLeg(leg);
  const color = motColor(kind);
  return isWalking(leg)
    ? `repeating-linear-gradient(to bottom, ${color} 0 4px, transparent 4px 8px)`
    : color;
}

/** Ein Halt im Diagramm: Knoten + Name + Zeit. */
function StopNode({
  name,
  platform,
  platformBus = false,
  clock,
  planned,
  date,
  punctuality,
  role,
  index = 0,
  inBackground = null,
  outBackground = null,
  t,
}: {
  name: string;
  platform: string | null;
  /** Bussteig statt Bahnsteig: „Steig C" statt „Gleis C". */
  platformBus?: boolean;
  clock: string | null;
  planned: string | null;
  date?: string | null;
  punctuality: Parameters<typeof PunctualityLabel>[0]["punctuality"];
  role: "start" | "interchange" | "end";
  /** Linien-Hintergrund der ankommenden Etappe (oberhalb des Knotens). */
  inBackground?: string | null;
  /** Linien-Hintergrund der abfahrenden Etappe (unterhalb des Knotens). */
  outBackground?: string | null;
  /** Position im Diagramm — taktet das Einblenden der Knoten. */
  index?: number;
  t: ReturnType<typeof useT>;
}) {
  /*
    Knoten wie auf der Karte (MapView, Route): Start ist der LEERE Ring mit
    Brand-Rand und heller Mitte, Ziel der GEFÜLLTE Brand-Punkt. (Bis 25.10.
    umgekehrt — auf Wunsch getauscht, damit „wo es losgeht" offen und „wo es
    endet" gesetzt aussieht.)
    Umstiege sind neutral grau wie die Zwischenhalte — zwei Ring-Stile in
    derselben Kette sahen nach zwei Bedeutungen aus.
  */
  const nodeClass =
    role === "start"
      ? `${PEARL_NODE_MAIN_OPEN} border-[var(--brand)]`
      : role === "end"
        ? `${PEARL_NODE_MAIN_FILLED} bg-[var(--brand)]`
        : PEARL_NODE_INTERCHANGE;
  const interchangeFill =
    outBackground && !outBackground.includes("gradient") ? outBackground : "var(--brand)";

  return (
    <div className={PEARL_ROW}>
      {/* Knoten sitzt auf der Achse; die Linie läuft vor und hinter ihm weiter,
          damit keine Lücke zwischen den Schritten entsteht. */}
      <div className="relative flex justify-center self-stretch">
        {/*
          Start und Ziel sind Enden der Kette: dort läuft die Achse nicht über
          den Knoten hinaus. Sie beginnt genau am Startknoten und endet am
          Zielknoten — sonst lugt oben bzw. unten ein Stummel heraus.
        */}
        {/*
          Oberhalb des Knotens: Farbe der ankommenden Etappe (der Start hat
          keine). Der Stummel ist so hoch wie der halbe Knoten, damit er genau
          an dessen Mitte endet.
        */}
        {role !== "start" ? (
          <span
            aria-hidden
            className={AXIS_CLASS}
            style={{
              ...AXIS_STYLE,
              bottom: "auto",
              height: `${PEARL_TEXT_CENTER_MAIN}rem`,
              background: inBackground ?? "transparent",
            }}
          />
        ) : null}
        {/*
          Unterhalb des Knotens: Farbe der abfahrenden Etappe (das Ziel hat
          keine). Vorher lief hier durchgehend Textfarbe — das war das schwarze
          Stück zwischen den farbigen Etappen.
        */}
        {role !== "end" ? (
          <span
            aria-hidden
            className={AXIS_CLASS}
            style={{ ...AXIS_STYLE, top: `${PEARL_TEXT_CENTER_MAIN}rem`, background: outBackground ?? "transparent" }}
          />
        ) : null}
        <span
          data-testid={`timeline-node-${role}`}
          /*
            `z-10` gehört hierher, nicht in die Klassen-Tabelle: ohne eigenen
            Stapelkontext verschluckt die Achse (3 px, darüber im DOM) den
            Halo. Im Screenshot war der Start-Punkt deshalb zur Hälfte
            abgeschnitten.
          */
          className={cn(PEARL_NODE_BASE, nodeClass)}
          style={
            {
              zIndex: 1,
              "--i": index,
              marginTop: `${pearlNodeOffsetRem(true, true)}rem`,
              ...(role === "interchange" ? { backgroundColor: interchangeFill } : {}),
            } as React.CSSProperties
          }
        >
          {role === "interchange" ? (
            <Icon name="repeat" size={9} className="text-[var(--on-line)]" />
          ) : null}
        </span>
      </div>
      <div className="min-w-0 pb-1">
        <p className={PEARL_NAME_MAIN}>{name}</p>
      </div>
      <div className="whitespace-nowrap text-right">
        {date ? (
          <p className="text-xs font-medium leading-none text-[var(--delay)]">
            {t("detail.onOtherDay", { date: date.split("-").slice(1).reverse().join(".") })}
          </p>
        ) : null}
        {/*
          Dieselbe Zeit-Regel wie Liste und Abfahrten (lib/timeLabel):
          Echtzeit + pünktlich -> „pünktlich", Echtzeit + Verspätung ->
          Planzeit + +N, keine Echtzeit -> nur die Planzeit.
        */}
        {/*
          Maßgeblich ist `punctuality.kind` (nur „known“ = echte Prognose aus
          EFA `monitored`). Ohne Prognose steht unten die Planzeit, auch wenn
          EFA eine Pseudo-Echtzeit mitschickt. Verfrühung zählt wie Verspätung:
          oben Echtzeit, unten Planzeit + Vorzeichen.
        */}
        {(() => {
          const hasForecast = punctuality.kind === "known";
          const delta = hasForecast ? punctuality.delayMin : 0;
          const sub: PunctualitySub = hasForecast
            ? delta !== 0
              ? "delay"
              : "punctual"
            : planned && planned !== clock
              ? "planned"
              : "none";
          return (
            <>
              <p className={PEARL_TIME_MAIN}>
                {hasForecast ? (clock ?? planned ?? "–") : (planned ?? clock ?? "–")}
              </p>
              <PunctualityNote sub={sub} planned={planned} delayMin={delta} alignEnd />
            </>
          );
        })()}
        {platform ? (
          <div className="mt-0.5">
            <PlatformNote platform={platform} bus={platformBus} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Fahrtabschnitt: Linie mit den Zwischenhalten dazwischen, damit der Verlauf
 * zwischen Start und Ziel in einer durchgehenden Bahn lesbar ist.
 */
function RideSegment({
  leg,
  legIndex,
  walking,
  showStops,
  onToggleStops,
  onFocus,
  focused,
  armed = true,
}: {
  leg: Leg;
  /** Index dieser Etappe in `connection.legs` (für den Kartenfokus). */
  legIndex: number;
  walking: boolean;
  showStops: boolean;
  onToggleStops: () => void;
  /** Etappe angetippt: Karte auf genau diesen Abschnitt zoomen. */
  onFocus?: (legIndex: number) => void;
  /** Diese Etappe ist gerade der Kartenfokus. */
  focused?: boolean;
  /**
   * Klick darf wirken. Falsch bei kleinem Blatt (`peek`): dort soll der Tipp
   * zuerst das Blatt aufziehen. `disabled` statt „Handler weglassen", damit
   * der Knopf nicht als toter Knopf aussieht und Screenreader es ansagen.
   */
  armed?: boolean;
}) {
  const t = useT();
  // Etappenlinie in der Verkehrsmittelfarbe (gleiche Regel wie das Badge).
  /*
    Ueber `motKindForLeg`: nur so wird der Ersatzbus erkannt — sein Code (17)
    steht VOR dem Verkehrsmittel-Code (mode.type 3 = Bus), sonst waere er blau.
  */
  const kind = motKindForLeg(leg);
  const lineColor = motColor(kind);
  const lineBackground = walking
    ? `repeating-linear-gradient(to bottom, ${lineColor} 0 4px, transparent 4px 8px)`
    : lineColor;

  return (
    <>
      {/* Fahrtzeile: Achse + Etappenkarte. Die linke Zelle trägt die Linie, die
          rechte die Karte. Zwischenhalte folgen darunter in denselben Spalten. */}
      <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
        <div className="relative flex justify-center">
          <span aria-hidden className={AXIS_CLASS} style={{ ...AXIS_STYLE, background: lineBackground }} />
        </div>

        <div
          data-testid="leg-card"
          className={cn(
            "mb-1 rounded-[var(--radius-field)] bg-[var(--canvas)] px-3 py-2",
            // Fokus sichtbar machen: die Etappe, auf die die Karte schaut.
            focused && "ring-2 ring-[var(--brand)]",
          )}
        >
          {(() => {
            const kopf = (
              <>
            {walking ? (
              // Fußweg als Linie wie jede andere: gleiche Badge-Höhe, Icon davor.
              // „Fußweg" bleibt als Text dahinter, damit die Etappe lesbar ist.
              <>
                <LineBadge
                  line=""
                  product={leg.product}
                  modeType={leg.modeType}
                  code={leg.code}
                  durationMin={leg.durationMin}
                  icon
                  // „Fußweg" und die Minuten stehen direkt daneben — das Badge
                  // wiederholte beides („Fußweg 3 Minuten Fußweg 3 min").
                  spoken="none"
                />
                <span className="min-w-0 truncate text-sm font-medium text-[var(--ink)]">{t("map.walk")}</span>
              </>
            ) : (
              <>
                <LineBadge
                  line={leg.line}
                  product={leg.product}
                  mot={leg.mot}
                  modeType={leg.modeType}
                  symbol={leg.symbol}
                  code={leg.code}
                  icon
                />
                <span className="min-w-0 text-sm font-medium text-[var(--ink)]">
                  {/*
                    Nur das Fahrtziel, ohne das Wort „Richtung" (Wunsch 20.12.):
                    in der 320-px-Spalte ist jedes Wort Platz, und Liniennummer
                    samt Ziel sagen schon, wohin es geht. Kein `truncate`: bei
                    320 px blieben 96 px fuer 129 px Text, und das Ziel stand
                    nur noch als „Richtung La…" da — genau die Angabe, fuer die
                    man das Detail oeffnet (gemessen 11.12.). Umbrechen ist hier
                    billiger als kuerzen.
                  */}
                  {leg.destination || "–"}
                </span>
              </>
            )}
            <span className="ml-auto inline-flex items-center gap-1 whitespace-nowrap text-xs text-[var(--ink-muted)]">
              <Icon name="clock" size={12} />
              {leg.durationMin} min
            </span>
              </>
            );
            /*
              Die Kopfzeile ist der ganze „Leg": Tipp darauf waehlt die Etappe.

              Hier stand `data-sheet-row` — der Marker fuer „Zeile mit eigener
              Aktion, zieht das Blatt NICHT auf". Ergebnis: im kleinen Blatt
              (`peek`) war der Knopf gesperrt (`armed`), und der Tipp lief ins
              Leere — genau auf der Linie passierte nichts, daneben klappte das
              Blatt auf (gemeldet 30.10.). Jetzt zaehlt der Tipp als Interaktion
              im Inhalt: das Blatt zieht erst auf, danach greift die Auswahl.

              Ohne `onFocus` bleibt es eine reine Anzeige (Tests).
            */
            return onFocus ? (
              <button
                type="button"
                /*
                  KEIN `data-sheet-row`: der Etappenkopf soll das Blatt aufziehen
                  duerfen, wenn es klein steht. `armed` sperrt den Klick nur,
                  solange niemand das Aufziehen uebernommen hat.
                */
                onClick={() => onFocus(legIndex)}
                disabled={!armed}
                aria-pressed={Boolean(focused)}
                /*
                  Kein `aria-label` mehr: es enthielt nur die Linie
                  („Auf der Karte zeigen: 17159"), sichtbar stehen dort aber
                  auch Abfahrtsort, Zeit und Ziel — WCAG 2.5.3 verlangt, dass
                  der sichtbare Text im Namen vorkommt. Ohne eigenen Namen ist
                  der Inhalt der Name und enthaelt alles, was dasteht.
                */
                className="flex w-full items-center gap-2 text-left disabled:cursor-default"
              >
                {kopf}
              </button>
            ) : (
              <div className="flex items-center gap-2">{kopf}</div>
            );
          })()}

          {leg.intermediateStops.length > 0 && (
            <button
              type="button"
              onClick={onToggleStops}
              aria-expanded={showStops}
              /* Eigene Aktion: darf das Sheet nicht zusätzlich aufziehen. */
              {...{ [SHEET_ROW]: "" }}
              /*
                Die Markenfarbe auf `--canvas` erreicht bei 12 px nur
                ~4,0:1. `--brand-strong` liegt in beiden Themes ueber 4,5:1
                (axe: color-contrast, gemessen 28.11.).
              */
              className="mt-1.5 min-h-8 text-left text-xs font-semibold text-[var(--brand-strong)]"
            >
              {(() => {
                /*
                  Einzahl und Mehrzahl getrennt: "1 Zwischenhalte" ist falsch.
                  Dieselbe Regel in allen drei Sprachen — im Italienischen
                  heisst es "1 fermata intermedia", im Englischen
                  "1 intermediate stop".
                */
                const n = leg.intermediateStops.length;
                if (showStops) return t(n === 1 ? "detail.hideStopsOne" : "detail.hideStops");
                return t(n === 1 ? "detail.showStopsOne" : "detail.showStops", { count: n });
              })()}
            </button>
          )}
        </div>
      </div>

      {showStops && leg.intermediateStops.length > 0 && (
        <ol className="contents">
          {leg.intermediateStops.map((stop, index) => {
            const skipped = stop.skipped === true;
            return (
            <li key={`${stop.name}-${index}`} className={PEARL_ROW}>
              <div className="relative flex justify-center self-stretch">
                <span aria-hidden className={AXIS_CLASS} style={{ ...AXIS_STYLE, background: lineColor }} />
                <span
                  className={cn(PEARL_NODE_BASE, PEARL_NODE_SMALL_OPEN)}
                  style={
                    {
                      zIndex: 1,
                      "--i": index,
                      marginTop: `${pearlNodeOffsetRem(false, false)}rem`,
                    } as React.CSSProperties
                  }
                />
              </div>
              <span className={PEARL_NAME_SMALL}>
                <span className={cn(skipped && "line-through")}>{stop.name}</span>
                {skipped ? (
                  <span className="ml-1 text-[0.6875rem] font-semibold text-[var(--delay)]">
                    {t("detail.skipped")}
                  </span>
                ) : null}
              </span>
              {/*
                Fahrzeit UND Verspaetung je Zwischenhalt: `delayMin === null`
                heisst „keine Prognose" (nichts hinschreiben), `0` heisst
                puenktlich — dann steht nur die Zeit.
              */}
              <span className={cn(PEARL_TIME_SMALL, skipped && "line-through")}>
                {stop.time ?? ""}
                {stop.delayMin != null && stop.delayMin !== 0 ? (
                  <span className="ml-1">
                    <DeltaText minutes={stop.delayMin} />
                  </span>
                ) : null}
              </span>
            </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

/**
 * Startzustand der Zwischenhalte: die erste ÖV-Etappe steht offen.
 *
 * „Erste ÖV-Etappe" heißt: der erste Leg, der kein Fußweg ist — bei einer
 * Verbindung „Fußweg → Zug → Bus" also der Zug, nicht der Fußweg. Hat diese
 * Etappe keine Zwischenhalte, bleibt alles zu (der Knopf fehlt dann ohnehin);
 * die nächste Etappe wird bewusst NICHT ersatzweise aufgeklappt.
 */
function initialOpenLegs(connection: Connection): Record<number, boolean> {
  const index = connection.legs.findIndex((leg) => !isWalking(leg));
  if (index < 0) return {};
  return connection.legs[index].intermediateStops.length > 0 ? { [index]: true } : {};
}

/** Umstieg: ruhige Lücke mit Wartezeit statt Linie. */
function TransferGap({ waitMinutes }: { waitMinutes: number }) {
  const t = useT();
  return (
    <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
      {/*
        Echte Lücke: oben und unten endet die Achse mit einem Stummel, in der
        Mitte steht nur ein gedämpfter gestrichelter Strich. Dadurch sind zwei
        Teilstrecken optisch getrennt — vorher lief die Linie durch und alles
        wirkte wie eine einzige Fahrt.
      */}
      {/*
        Echte Lücke zwischen zwei Fahrten: hier läuft KEINE Linie. Nur ein
        kleiner, blasser Punkt markiert den Bruch — sonst sähe der Umstieg wie
        eine durchgehende Fahrt aus.
      */}
      {/*
        Lücke: hier läuft keine Linie. Sie ist so hoch wie der Knoten, damit
        der Umstieg-Knoten in der nächsten Zeile exakt auf der Achsenmitte
        sitzt — vorher verschob sich der Ring um ein paar Pixel.
      */}
      <div data-testid="timeline-gap" className="relative flex items-start justify-center pt-2">
        <span aria-hidden className="h-6 w-[3px] rounded-full bg-[var(--line)]/60" />
      </div>
      <div className="py-2">
        <p className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
          <Icon name="repeat" size={12} />
          {waitMinutes > 0 ? t("detail.transferWait", { min: waitMinutes }) : t("detail.transfer")}
        </p>
      </div>
    </div>
  );
}

/**
 * Detailansicht als durchgehendes Etappen-Diagramm (Spec 6.4):
 * Knoten je Halt, Linie je Fahrt, Gehweg gestrichelt, Umstieg als Lücke.
 */
export function DetailRail({
  connection,
  onClose,
  shareContext,
  backLabel,
  onFocusLeg,
  focusedLeg = null,
  sheetSnap = "full",
  fare = null,
  fareKindLabel,
  onOpenFares,
  onStartCompanion,
}: {
  connection: Connection;
  onClose: () => void;
  /** Etappe angetippt: Karte auf diesen Abschnitt zoomen. */
  onFocusLeg?: (legIndex: number) => void;
  /** Etappe, die die Karte gerade zeigt (Index) — wird hervorgehoben. */
  focusedLeg?: number | null;
  /**
   * Stufe des mobilen Blattes. Bei `peek` sind die Etappen absichtlich nicht
   * anklickbar: der Tipp soll zuerst das Blatt aufziehen (DragSheet), nicht
   * gleichzeitig die Karte auf einen Abschnitt zoomen. Gemeldet am 28.10. —
   * man konnte im kleinen Blatt „durchklicken" und sah nichts davon.
   * Desktop reicht immer `full` (statisches Layout, kein Ziehen).
   */
  sheetSnap?: SheetSnap;
  /** Start/Ziel/Datum/Zeit der offenen Suche, damit der Link reproduzierbar ist. */
  shareContext?: ShareContext;
  /**
   * Mobil: statt eines X ein Zurück-Pfeil mit Beschriftung. Das Detail hat die
   * Liste ersetzt — „schließen" würde die ganze Ergebnisansicht verwerfen,
   * „zurück" heißt: Liste wieder her, Route bleibt.
   */
  backLabel?: string;
  /**
   * Fahrpreis der Verbindung fuer den gewaehlten Tarif. erscheint in der
   * Kopfzeile; ein Tipp oeffnet das Tarif-Sheet. Fehlt er, bleibt die Zeile weg.
   */
  fare?: { value: number; kind: string } | null;
  /** Beschriftung des gewaehlten Tarifs, z. B. "Einzelfahrschein". */
  fareKindLabel?: string;
  /** Preis angetippt: Tarif-Sheet oeffnen. */
  onOpenFares?: () => void;
  /**
   * „Fahrt begleiten": Verbindung an den Fahrtbegleiter uebergeben. Fehlt der
   * Handler (z. B. in Tests), bleibt der Knopf weg.
   */
  onStartCompanion?: (connection: Connection) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const isMobile = useIsMobile();
  const [openLegs, setOpenLegs] = useState<Record<number, boolean>>(() => initialOpenLegs(connection));
  /*
    Der Rail bleibt beim Wechsel der Verbindung montiert — nur `connection`
    tauscht. Ohne diesen Abgleich zeigte die neue Verbindung die aufgeklappten
    Etappen-Indizes der alten. Das Anpassen im Render (statt im Effekt) kommt
    vor dem ersten Bild, es flackert also nichts.
  */
  const [openLegsFor, setOpenLegsFor] = useState(connection);
  if (openLegsFor !== connection) {
    setOpenLegsFor(connection);
    setOpenLegs(initialOpenLegs(connection));
  }

  const timeline = buildTimeline(connection);
  const canCompanion = connection.legs.some(isRideLeg);

  /*
    Alle Meldungen der Verbindung an EINER Stelle: sie haengen in EFA an
    einzelnen Etappen, im Kopf gebuendelt sind sie aber sofort sichtbar —
    doppelte Eintraege (gleiche Meldung an mehreren Etappen) fallen weg.
  */
  const notices = useMemo(() => {
    const gesehen = new Set<string>();
    return connection.legs
      .flatMap((leg) => leg.notices ?? [])
      .filter((notice) => {
        const schluessel = `${notice.title}|${notice.html.slice(0, 40)}`;
        if (gesehen.has(schluessel)) return false;
        gesehen.add(schluessel);
        return true;
      });
  }, [connection]);

  return (
    <Sheet
      role="dialog"
      ariaLabel={t("detail.title")}
      /*
        Mobil deckt das Blatt die Karte — modal, mit Fokus im Dialog.
        Auf dem Desktop steht es neben der Liste: kein Trap, sonst käme man
        mit der Tastatur nicht mehr zur Liste zurück.
      */
      modal={isMobile}
      onClose={onClose}
      className="pointer-events-auto relative rounded-none md:rounded-[var(--radius-sheet)]"
    >
      {/* `data-sheet-head`: Kopf bleibt vom Aufziehen ausgenommen — hier liegen
          die Knöpfe (X, Stops einblenden), die man treffen will. */}
      <SheetHeader className="px-4 pt-1.5 pb-2.5" {...{ [SHEET_HEAD]: "" }}>
        <div className="min-w-0 flex-1">
          {/* Referenz-Kopfzeile: 15px Titel, 12px Unterzeile, 12px Abstand oben. */}
          <p className="truncate text-base font-semibold leading-tight tabular text-[var(--ink)]">
            {connection.depart} – {connection.arrive}
          </p>
          {/*
            Umbruch nur ZWISCHEN den Angaben: jedes Stueck ist `nowrap`, damit
            „32 min" zusammenbleibt. So kann der Tarifname in die zweite Zeile
            rutschen, statt abgeschnitten zu werden (Wunsch 17.12.).
          */}
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs leading-tight text-[var(--ink-muted)]">
            <Icon name="clock" size={12} className="shrink-0" />
            <DurationText value={connectionMinutes(connection.legs)} className="shrink-0" />
            <Icon name="repeat" size={12} className="ml-0.5 shrink-0" />
            <span className="shrink-0">{connection.interchange === 0
            ? t("results.direct")
            : t(connection.interchange === 1 ? "results.interchangeOne" : "results.interchangeMany", { count: connection.interchange })}</span>
          </p>
          {/*
            Fahrpreis in einer EIGENEN Zeile (Wunsch 17.12.): neben Dauer und
            Umstiegen war er auf dem Telefon eingeengt (Tarifname fiel raus).
          */}
          {/*
            Der Preis kommt erst mit der Tarifabfrage. Die Zeile steht deshalb
            immer im Baum und haelt ihre Hoehe — sonst wuchs der Kopf beim
            Eintreffen des Preises und schob den Inhalt nach unten
            (gemeldet 18.12.).
          */}
          <p
            data-testid="detail-fare-slot"
            /*
              Der Preis kommt asynchron mit der Tarifabfrage. Als Live-Region
              bekommen Screenreader ihn mit, wenn er eintrifft — vorher
              erschien er still, und wer nicht zufällig hinnavigierte, hörte
              nie einen Fahrpreis (auch beim Tarifwechsel nicht).
            */
            role="status"
            aria-live="polite"
            className="mt-0.5 flex min-h-6 items-center gap-1.5 text-xs leading-tight text-[var(--ink-muted)]"
          >
            {fare ? (
              <>
                <button
                  type="button"
                  data-testid="detail-fare"
                  onClick={() => onOpenFares?.()}
                  aria-label={t("fare.openSheet", { price: formatPrice(fare.value, locale) })}
                  aria-haspopup="dialog"
                  className="-my-1 inline-flex min-h-6 items-center py-1 font-semibold text-[var(--brand)] tabular"
                >
                  {formatPrice(fare.value, locale)}
                </button>
                {fareKindLabel ? (
                  <span className="min-w-0 truncate text-xs">{fareKindLabel}</span>
                ) : null}
              </>
            ) : null}
          </p>
        </div>
        {/* Begleiter, Teilen und Schließen nebeneinander, gleiche Höhe wie in
            der Liste (Reload/X) — alle als quadratische Icon-Buttons. */}
        <div className="flex shrink-0 items-center gap-1">
          {onStartCompanion && canCompanion ? (
            <button
              type="button"
              data-testid="detail-companion"
              onClick={() => onStartCompanion(connection)}
              aria-label={t("companion.start")}
              title={t("companion.start")}
              className="grid size-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
            >
              <Icon name="route" size={17} />
            </button>
          ) : null}
          <ShareButton connection={connection} context={shareContext} />
          <button
            type="button"
            onClick={onClose}
            aria-label={backLabel ?? t("detail.close")}
            className={cn(
              "grid h-9 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]",
              backLabel ? "mr-1 w-auto gap-1 px-2.5 pr-3" : "size-9",
            )}
          >
            {backLabel ? (
              <span className="inline-flex items-center gap-1 text-sm font-medium">
                <Icon name="arrow-left" size={17} />
                {backLabel}
              </span>
            ) : (
              <Icon name="x" size={18} />
            )}
          </button>
        </div>
      </SheetHeader>


      {/*
        Meldungen der Verbindung (Sperre, Ersatzverkehr …). Sie haengen an der
        Verbindung — deshalb hier im Kopf und nicht an einer Etappe.
      */}

      <SheetBody className="px-4 pb-6 pt-2">
        {/*
          Meldungen ganz oben im Inhalt — innerhalb des scrollbaren Bereichs,
          sonst liessen sich lange Texte nicht lesen (sie standen zwischen Kopf
          und Inhalt und waren dort abgeschnitten).
        */}
        {notices.length ? (
          /*
            Gleiche Fläche wie in den Abfahrten: Linie unten, `canvas`-Hintergrund,
            16 px innen. Der Body hat selbst `px-4 pt-2` — die negativen Ränder
            heben das auf, damit der Streifen wie dort über die volle Breite
            läuft und oben nichts doppelt polstert.
          */
          /*
            `mb-3`: die Perlenkette begann direkt an der Trennlinie (Abstand
            gemessen: 0 px). Das Polstern INNEN half nicht — der erste Knoten
            setzt am unteren Rand des Streifens an, also braucht es Luft
            danach.
          */
          <div className="-mx-4 -mt-2 mb-3 border-b border-[var(--line)] bg-[var(--canvas)] px-4">
            <NoticeList notices={notices} />
          </div>
        ) : null}
        {timeline.map((step, index) => {
          if (step.kind === "stop") {
            /*
              Die Stummel ueber/unter dem Knoten tragen die Farbe der
              anliegenden Etappe. "Ankommend" ist die letzte Fahrt davor,
              "abfahrend" die naechste danach.
            */
            const davor = [...timeline.slice(0, index)].reverse().find((s) => s.kind === "ride");
            const danach = timeline.slice(index + 1).find((s) => s.kind === "ride");
            /*
              Am Start zaehlt die abfahrende Etappe, am Ziel die ankommende.
              Ein Umstieg hat beide — dort bleibt es beim Bahnsteig, wenn eine
              der beiden eine Bahn ist.
            */
            const anliegende = step.role === "end" ? davor?.leg : danach?.leg;
            const umstieg = step.role === "interchange";
            const gattungen = [davor?.leg, danach?.leg].filter(Boolean).map((leg) => motKindForLeg(leg!));
            const platformBus = umstieg
              ? gattungen.length > 0 && gattungen.every((kind) => kind !== "train")
              : Boolean(anliegende) && motKindForLeg(anliegende!) !== "train";
            return (
              <StopNode
                key={`stop-${index}`}
                name={step.name}
                platform={step.stop?.platform ?? null}
                platformBus={platformBus}
                clock={step.time}
                planned={step.planned}
                date={step.date !== localNow().date ? step.date : null}
                punctuality={step.stop?.punctuality ?? { kind: "unknown" }}
                role={step.role}
                index={index}
                inBackground={davor ? legLineBackground(davor.leg) : null}
                outBackground={danach ? legLineBackground(danach.leg) : null}
                t={t}
              />
            );
          }
          if (step.kind === "ride") {
            const legIndex = connection.legs.indexOf(step.leg);
            return (
              <Fragment key={`ride-${index}`}>
                <RideSegment
                  leg={step.leg}
                  legIndex={legIndex}
                  walking={step.walking}
                  showStops={Boolean(openLegs[legIndex])}
                  onToggleStops={() =>
                    setOpenLegs((current) => ({ ...current, [legIndex]: !current[legIndex] }))
                  }
                  onFocus={onFocusLeg}
                  focused={focusedLeg === legIndex}
                  armed={sheetSnap === "full"}
                />
              </Fragment>
            );
          }
          return <TransferGap key={`transfer-${index}`} waitMinutes={step.waitMinutes} />;
        })}

      </SheetBody>
    </Sheet>
  );
}
