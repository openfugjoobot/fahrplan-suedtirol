"use client";

import { useEffect, useRef, useState } from "react";
import type { Connection, Leg } from "@/domain/connection";
import { LineBadge } from "@/components/ui/LineBadge";
import { PunctualityNote, DeltaText } from "@/components/ui/PunctualityNote";
import { Icon } from "@/components/ui/Icon";

import { cn } from "@/lib/cn";
import { merkeFokusQuelle } from "@/components/ui/useDialog";
import { useT } from "@/i18n/provider";
import { DurationText } from "@/components/ui/DurationText";
import { timeDisplay } from "@/lib/timeLabel";
import { localNow } from "@/lib/zone";

/**
 * Etappen-Badges wie die Favoriten-Pills in der Suchmaske:
 * alle Etappen in einer Zeile (horizontal scrollbar), der `…`-Button klappt
 * sie umbrechend auf. Der Button erscheint nur, wenn die Kette wirklich über
 * den Rand läuft — bei zwei Etappen gäbe es nichts zu öffnen.
 */
function LegBadges({ legs, expandableChain = false }: { legs: Leg[]; expandableChain?: boolean }) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  /*
    Ketten-Aufklappen gibt es nur noch, wo es hingehoert: in Favoriten und
    zuletzt gesuchten Verbindungen. In Suchergebnissen bleibt die Kette in der
    Zeile — der Punkt-Knopf entfaellt dort.
  */
  const [overflowing, setOverflowing] = useState(false);
  const chainRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = chainRef.current;
    if (!element || expanded) return;
    const check = () => setOverflowing(element.scrollWidth > element.clientWidth + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [legs, expanded]);
  const badge = (leg: Leg, key: string) => (
    <LineBadge
      key={key}
      line={leg.line}
      product={leg.product}
      symbol={leg.symbol}
      code={leg.code}
      mot={leg.mot}
      modeType={leg.modeType}
      durationMin={leg.durationMin}
      icon
    />
  );

  if (expanded) {
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        {legs.map((leg, index) => (
          <span key={`${leg.line}-${index}`} data-testid="leg-badge" className="shrink-0">
            {badge(leg, `${leg.line}-${index}`)}
          </span>
        ))}
      </span>
    );
  }

  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.5">
      <span
        ref={chainRef}
        className="fav-scroll fav-scroll--quiet flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5 pr-1"
        data-testid="leg-chain"
      >
        {/*
          Inneres Band zentriert: passt es, steht die Kette in der Mitte der
          Zeile; ist sie breiter als die Zeile, scrollt sie von links (Wunsch
          17.12.). `mx-auto` statt `justify-center`, damit der Anfang bei
          Ueberbreite nicht abgeschnitten wird.
        */}
        <span className="flex items-center gap-1">
        {legs.map((leg, index) => (
          <span key={`${leg.line}-${index}`} data-testid="leg-badge" className="shrink-0">
            {badge(leg, `${leg.line}-${index}`)}
          </span>
        ))}
        {/*
          Kette ist jetzt vollständig (alle Etappen, horizontal scrollbar).
          Der Punkt-Knopf bleibt als letztes Glied: er klappt die Kette
          umbrechend auf, damit man ohne Wischen alles auf einen Blick sieht.
        */}
        {overflowing && expandableChain && (
          <button
            type="button"
            aria-label={t("detail.allLegs")}
            aria-expanded={false}
            data-testid="legs-expand"
            onClick={(event) => {
              // Der Klick gehört den Badges, nicht der Zeile (Detailansicht).
              event.stopPropagation();
              setExpanded(true);
            }}
            className="inline-flex h-6 shrink-0 items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)] px-2 text-xs leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
            style={{ marginRight: 2 }}
          >
            …
          </button>
        )}
        </span>
      </span>
    </span>
  );
}

/**
 * Eine Verbindung. Zeiten sind die Hauptinformation: geplante Zeit klein,
 * erwartete Zeit groß; Verspätung als +N.
 */
interface ConnectionRowProps {
  connection: Connection;
  index: number;
  /** Kette per Punkt-Knopf aufklappbar (Favoriten, zuletzt gesucht). */
  expandableChain?: boolean;
  selected: boolean;
  /**
   * Zeile antippen: Verbindung auf die Karte legen UND Details öffnen.
   * Ein Ziel pro Zeile — der schmale Pfeil als zweites Ziel war die häufigste
   * Fehlbedienung.
   */
  onSelect: (index: number) => void;
}

export function ConnectionRow({
  connection,
  index,
  selected,
  onSelect,
  expandableChain = false,
}: ConnectionRowProps) {
  const t = useT();
  const first = connection.legs[0];
  const last = connection.legs[connection.legs.length - 1];
  const departure = first?.departure ?? null;
  const arrival = last?.arrival ?? null;
  const departureTime = timeDisplay(
    departure?.realtime ?? connection.depart ?? null,
    departure?.planned ?? connection.depart ?? null,
    departure?.punctuality ?? { kind: "unknown" },
  );
  const arrivalTime = timeDisplay(
    arrival?.realtime ?? connection.arrive ?? null,
    arrival?.planned ?? connection.arrive ?? null,
    arrival?.punctuality ?? { kind: "unknown" },
  );
  // Datum der Verbindung (YYYY-MM-DD) aus dem ersten Leg; Label nur wenn nicht heute.
  const connectionDate = connection.legs[0]?.departure?.date ?? null;
  const today = localNow().date;
  const isDifferentDate = Boolean(connectionDate) && connectionDate !== today;
  /** „18.12." — die Anzeige will Tag und Monat, nicht das ISO-Datum. */
  const dateLabel = connectionDate ? connectionDate.split("-").slice(1).reverse().join(".") : null;
  /*
    Die großen Zeiten stehen ohne Wort da. Screenreader sollen „Abfahrt 22:18"
    und „Ankunft 23:06" hören, nicht zwei nackte Zahlen.
  */
  const departureSpoken = /^\d{1,2}:\d{2}$/.test(departureTime.main)
    ? `${t("detail.departing")} ${departureTime.main}`
    : departureTime.main;
  const arrivalSpoken = /^\d{1,2}:\d{2}$/.test(arrivalTime.main)
    ? `${t("detail.arriving")} ${arrivalTime.main}`
    : arrivalTime.main;

  return (
    /*
      Zwei getrennte Klickziele: die Zeile wählt die Verbindung auf der Karte
      aus, der schmale Griff rechts öffnet die Details. Die Auswahl ist bewusst
      ein `<button>` und der Griff ein Geschwister — verschachtelte Buttons
      wären ungültiges HTML und für Tastatur/Screenreader nicht mehr trennbar.
    */
    <div
      className={cn(
        "flex w-full items-stretch rounded-[var(--radius-field)]",
        "transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)]",
        selected
          ? "bg-[var(--brand-soft)] shadow-[inset_3px_0_0_0_var(--brand)]"
          : "hover:bg-[var(--canvas)]",
      )}
    >
    <button
      type="button"
      data-testid="connection-row"
      onClick={() => {
        // Fokus-Rückweg merken, bevor die Liste (unter 1332 px) dem Detail weicht.
        merkeFokusQuelle();
        onSelect(index);
      }}
      aria-current={selected ? "true" : undefined}
      aria-haspopup="dialog"
      className={cn(
        /*
          Die Zeile ist auf beiden Größen die volle Trefferfläche: kein
          abgetrennter Pfeil mehr, der 32 px schmal war.
        */
        /*
          `items-start`: Abfahrt und Ankunft beginnen auf derselben Hoehe.
          Mit `items-center` rutschte die Zeit nach oben, sobald darunter eine
          Zeile stand („puenktlich", Verspaetung) — die beiden Zeiten standen
          dann nicht mehr auf einer Linie (gemeldet 17.12.).
        */
        "grid min-w-0 flex-1 grid-cols-[auto_1fr_auto] items-start gap-x-3 gap-y-1 rounded-[var(--radius-field)] px-3 py-3 text-left",
        // Druckrückmeldung: Auf Touch ist eine Farbänderung zu leise — die
        // Zeile gibt unter dem Finger kurz nach.
        "transition-transform duration-[160ms] ease-[var(--ease-out)] active:scale-[0.98]",
        "active:bg-[var(--brand-soft)]/60",
      )}
    >
      <span className="flex flex-col">
        {/*
          Eine Regel für alle Ansichten (siehe lib/timeLabel):
          Echtzeit da + pünktlich -> „pünktlich"; Echtzeit da + Verspätung ->
          Planzeit + +N; keine Echtzeit -> nur die Planzeit, keine zweite Zeile.
        */}
        {/*
          Das Datum steht nicht mehr ueber der Abfahrt (das schob die grosse
          Zeit nach unten, waehrend Dauer und Ankunft oben blieben), sondern an
          der Stelle des Echtzeit-Hinweises: eine Zeile unter der Zeit, gleiche
          Hoehe wie „puenktlich"/„+N". Gibt es Echtzeit, gewinnt sie und das
          Datum tritt zurueck (Wunsch 17.12.).
        */}
        <span className="text-xl font-bold leading-none text-[var(--ink)] tabular">
          <span aria-hidden="true">{departureTime.main}</span>
          <span className="sr-only">{departureSpoken}</span>
        </span>
        {/*
          Feste Hoehe fuer den Hinweis: ohne Echtzeit gibt es keine zweite
          Zeile, die Verbindung waere dann 16 px niedriger und die Etappenkette
          saesse in jeder Zeile woanders (gemeldet 17.12.).
        */}
        <span className="mt-1 flex min-h-[0.75rem] items-start">
          {isDifferentDate && dateLabel && departureTime.sub === "none" ? (
            <span className="text-xs leading-none text-[var(--ink-muted)]">
              {t("detail.onOtherDay", { date: dateLabel })}
            </span>
          ) : (
            <PunctualityNote
              sub={departureTime.sub}
              planned={departure?.planned}
              delayMin={departureTime.delayMin}
              cancelled={Boolean(departure?.cancelled)}
              className="leading-none"
            />
          )}
        </span>
      </span>

      <span className="min-w-0">
        {/*
          Gleiche Groesse wie die Ziel-Zeile im Kopf (`text-xs`): die kleinere
          Stufe (0,625 rem) war auf Wunsch nur ein Versuch, Dauer und Umstiege
          in eine Zeile zu bekommen — auf Wunsch 17.12. wieder zurueckgenommen.
          Auf sehr schmalen Telefonen (360 px) kann „2x umsteigen" dadurch
          wieder unter die Dauer rutschen; die Zeilenhoehe bleibt trotzdem
          gleich, weil der Platz unter den Zeiten fest reserviert ist.
        */}
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.7rem] text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1">
            <Icon name="clock" size={13} />
            <DurationText value={connection.duration} />
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon name="repeat" size={13} />
            {connection.interchange === 0
              ? t("results.direct")
              : t(connection.interchange === 1 ? "results.interchangeOne" : "results.interchangeMany", { count: connection.interchange })}
          </span>
        </span>
      </span>

      <span className="flex flex-col items-end">
        <span className="text-xl font-bold leading-none text-[var(--ink)] tabular">
          <span aria-hidden="true">{arrivalTime.main}</span>
          <span className="sr-only">{arrivalSpoken}</span>
        </span>
        {/*
          „pünktlich" nur EINMAL pro Zeile: standen Abfahrt und Ankunft beide
          pünktlich, wiederholte die Zeile das Wort (fünf Zeilen, zehnmal grün).
          Ein Hinweis an der Ankunft ist nur dann Information, wenn er sich von
          der Abfahrt unterscheidet — eine Verspätung bei der Ankunft also
          immer, „pünktlich" nur, wenn die Abfahrt es nicht schon sagt.

          Auch hier eine feste Hoehe, damit die Zeile ohne Hinweis nicht
          schrumpft (siehe Abfahrt).
        */}
        <span className="mt-1 flex min-h-[0.75rem] items-start justify-end">
          {arrivalTime.sub === "punctual" && departureTime.sub !== "punctual" ? (
            <span className="text-xs font-semibold leading-none text-[var(--ok)]">
              {t("punctuality.punctual")}
            </span>
          ) : arrivalTime.sub === "delay" ? (
            <span className="flex items-baseline justify-end gap-1 text-xs leading-none text-[var(--ink-muted)] tabular">
              {arrival?.planned ?? ""}
              <DeltaText minutes={arrivalTime.delayMin} />
            </span>
          ) : null}
        </span>
      </span>

      {/*
        Kette ueber die ganze Breite (Wunsch 17.12.): sie steht in einer eigenen
        Zeile ueber den Zeiten, statt in der schmalen mittleren Spalte
        abgeschnitten zu werden.
      */}
      <span className="col-span-3 flex min-w-0 items-center gap-2">
        {/*
          Hinweis-Zeichen LINKS vom Linienband (Wunsch 17.12.): es gehoert zur
          Verbindung als Ganzes und steht so vor dem, was die Kette zeigt —
          eigener Platz als Flex-Glied, damit lange Ketten nicht darueber
          scrollen.
        */}
        {connection.legs.some((leg) => leg.notices?.length) ? (
          <span
            role="img"
            aria-label={t("detail.noticesAria")}
            title={t("detail.noticesAria")}
            className="shrink-0 text-[var(--delay)]"
          >
            <Icon name="triangle-alert" size={16} />
          </span>
        ) : null}
        <LegBadges legs={connection.legs} expandableChain={expandableChain} />
      </span>

    </button>


    </div>
  );
}
