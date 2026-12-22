"use client";

import type { TFunction } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/messages";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/ui/Icon";
import {
  PEARL_AXIS,
  PEARL_AXIS_STYLE,
  PEARL_NAME_MAIN,
  PEARL_NAME_SMALL,
  PEARL_NODE_BASE,
  PEARL_NODE_INTERCHANGE,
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
import { DeltaText } from "@/components/ui/PunctualityNote";
import type { NodeRole, Row } from "./rowModel";

/**
 * Die Bausteine der Zeilen: Knoten, Statuszeile und die Perlenkette.
 *
 * Eigene Datei, weil sie nur Darstellung sind — sie bekommen Status, Farbe und
 * Breite von aussen und rechnen nichts. Die Regeln, welcher Halt welchen
 * Status hat, stehen in `rowModel.ts`; hier wird daraus das Bild.
 *
 * `Node` und `StopLine` werden auch ausserhalb der Kette gebraucht (Uebersicht,
 * Etappenwahl), deshalb sind sie exportiert.
 */

/**
 * Mitte der Namenszeile in der Reiseuebersicht. Die Zeilen sind enger als in
 * der Perlenkette (`py-0.5` und `leading-tight` statt `py-1` mit
 * Standard-Zeilenhöhe), damit die Karte flach bleibt. Knoten und
 * Achsen-Stummel sitzen damit trotzdem auf der ersten Textzeile.
 */
export const OVERVIEW_TEXT_CENTER_REM = 0.8;
export const OVERVIEW_NODE_OFFSET_REM = OVERVIEW_TEXT_CENTER_REM - 0.5;

/*
  Der Start- und der Zielknoten einer Etappe sind strukturell, nicht vom
  Fortschritt abhaengig: Start bleibt ein offener Ring, das Etappenziel ein
  gefuellter Knoten (beim Umstieg mit Wechselsymbol). Vorher wurde das Ziel
  einer Zwischenetappe als kleiner grauer Punkt gezeichnet und ein Fussweg
  endete als „naechster Halt" — die Kette hatte damit keinen klaren Anfang
  und kein klares Ende. Die Farbe kommt jetzt von der Etappe selbst.
*/
export function Node({
  role,
  color,
  testId,
}: {
  role: NodeRole;
  color: string;
  /**
   * Eigene Testid fuer Knoten ausserhalb der Perlenkette (Uebersicht). Ohne
   * sie hiessen die beiden Start-/Zielknoten der Uebersicht wie die der
   * Kette, und `getByTestId("companion-node-…")` fände sie doppelt.
   */
  testId?: string;
}) {
  /*
    Gefuellt = hinter uns bzw. Ziel/Umstieg, offen = vor uns bzw. Start.
    Nur Start und Ziel sind grosse Knoten (Etappengrenzen). Der Halt mit
    Status „current" steht in der Kette VOR dem Standort-Marker — er liegt
    also schon hinter uns und wird wie ein gefahrener Halt grau gefuellt
    dargestellt (gemeldet 20.12.).
  */
  const FILLED: ReadonlySet<NodeRole> = new Set(["destination", "interchange"]);
  const OUTLINED: ReadonlySet<NodeRole> = new Set(["start"]);
  const classes: Record<NodeRole, string> = {
    start: PEARL_NODE_MAIN_OPEN,
    destination: PEARL_NODE_MAIN_FILLED,
    interchange: PEARL_NODE_INTERCHANGE,
    next: PEARL_NODE_SMALL_OPEN,
    passed: PEARL_NODE_SMALL_FILLED,
    planned: PEARL_NODE_SMALL_OPEN,
  };
  return (
    <span
      aria-hidden
      data-testid={testId ?? `companion-node-${role}`}
      className={cn(PEARL_NODE_BASE, classes[role])}
      style={
        FILLED.has(role)
          ? { backgroundColor: color }
          : OUTLINED.has(role)
            ? { borderColor: color }
            : undefined
      }
    >
      {role === "interchange" ? (
        <Icon name="repeat" size={9} className="text-[var(--on-line)]" />
      ) : null}
    </span>
  );
}

/**
 * Halt in der Status-Box: Icon links, Label oben, Haltestelle darunter.
 * Ausstieg/Einstieg, aktueller und naechster Halt nutzen dieselbe Zeile,
 * damit sie auf einer Ebene und im selben Design stehen.
 */
export function StopBoxRow({
  icon,
  label,
  name,
  testId,
}: {
  icon: IconName;
  label: string | null;
  name: string;
  testId?: string;
}) {
  return (
    <p
      data-testid={testId}
      className="flex items-start gap-2 text-sm text-[var(--ink)]"
    >
      <Icon
        name={icon}
        size={16}
        className="mt-0.5 shrink-0 text-[var(--brand)]"
      />
      <span className="min-w-0">
        {label ? (
          <span className="block text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
            {label}
          </span>
        ) : null}
        <span className="block font-semibold">{name}</span>
      </span>
    </p>
  );
}

/** Ein Halt in der Perlenkette — dieselbe Achse und Knoten wie im Detail. */
export function StopLine({
  row,
  role,
  color,
  platformKey,
  top = false,
  bottom = false,
  t,
}: {
  row: Row;
  role: NodeRole;
  color: string;
  platformKey: MessageKey;
  top?: boolean;
  bottom?: boolean;
  t: TFunction;
}) {
  /*
    Fett und gross sind nur der erste Halt oben und das Etappenziel ganz
    unten — unabhaengig vom Fortschritt. Vorher wurde stattdessen der
    aktuelle Halt („hinter meiner Position") hervorgehoben, sobald der
    Start schon gefahren war (gemeldet 19.12.).
  */
  const mainRole = top || bottom;
  /*
    Knoten auf die erste Textzeile der Zeile zentrieren: grosse Hauptknoten
    (size-4) und kleine Zwischenknoten (size-3) haben unterschiedliche
    Radien, ebenso die Zeilen mit Haupttext (text-base) und kleinem Text
    (text-sm plus py-1). Ohne den Versatz sass jede Perle rund 4–8 px zu hoch
    neben ihrem Namen (gemeldet 20.12.).
  */
  const largeNode =
    role === "start" || role === "destination" || role === "interchange";
  const textCenterRem = mainRole ? PEARL_TEXT_CENTER_MAIN : PEARL_TEXT_CENTER_SMALL;
  const nodeOffsetRem = pearlNodeOffsetRem(mainRole, largeNode);
  return (
    <div data-testid={`companion-stop-${row.status}`} className={PEARL_ROW}>
      <div className="relative flex justify-center self-stretch">
        <span
          aria-hidden
          className={PEARL_AXIS}
          style={{
            ...PEARL_AXIS_STYLE,
            background: color,
            /*
              Die Achse endet an den beiden Etappengrenzen exakt in der
              Knotenmitte. Unten zaehlt der Abstand von der Oberkante, nicht
              `bottom`: bei umgebrochenem Namen oder Steig-Zeile ist die Zeile
              hoeher als der Knoten, der Stummel ragte sonst darunter hervor.
            */
            ...(top ? { top: `${textCenterRem}rem` } : {}),
            ...(bottom
              ? { top: "0", bottom: "auto", height: `${textCenterRem}rem` }
              : {}),
          }}
        />
        <span
          className="flex shrink-0"
          style={{ marginTop: `${nodeOffsetRem}rem` }}
        >
          <Node role={role} color={color} />
        </span>
      </div>
      <div className={cn("min-w-0", mainRole ? "pb-1" : undefined)}>
        <p className={mainRole ? PEARL_NAME_MAIN : PEARL_NAME_SMALL}>
          <span
            className={cn(
              row.skipped && "line-through decoration-[var(--delay)]",
            )}
          >
            {row.name}
          </span>
          {row.skipped ? (
            <span className="ml-1.5 rounded-full bg-[var(--delay-soft)] px-1.5 py-0.5 text-[0.625rem] font-bold uppercase text-[var(--delay)]">
              {t("detail.skipped")}
            </span>
          ) : null}
        </p>
      </div>
      <div
        className={cn(
          mainRole ? PEARL_TIME_MAIN : PEARL_TIME_SMALL,
          "whitespace-nowrap text-right",
        )}
      >
        <span className={cn(row.skipped && "line-through")}>
          {row.planned ?? row.actual ?? "–"}
        </span>
        {row.delayMin != null && row.delayMin !== 0 ? (
          <span className="ml-1">
            <DeltaText minutes={row.delayMin} muted={row.status === "passed"} />
          </span>
        ) : null}
        {row.platform && mainRole ? (
          <p className="text-xs text-[var(--ink-muted)]">
            {t(platformKey, { platform: row.platform })}
          </p>
        ) : null}
      </div>
    </div>
  );
}

