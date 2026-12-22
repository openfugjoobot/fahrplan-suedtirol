"use client";

import type { PointerEvent as ReactPointerEvent } from "react";
import type { Stop } from "@/domain/stop";
import { useT } from "@/i18n/provider";
import { placePrefix, stripPlacePrefix, withPlacePrefix } from "@/lib/efaPlace";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { stopIcon } from "@/components/ui/stopIcon";
import {
  DIM_NODE,
  RING_NODE_BUTTON,
  RING_NODE_GOAL,
  RING_NODE_GOAL_HIGHLIGHT,
  RING_NODE_HIGHLIGHT,
  RING_NODE_IDLE,
} from "./stopNode";

/**
 * Ein Kreis der Schnellwahl: Haltestellen-Symbol im runden Knopf, Name und Ort
 * darunter.
 *
 * Eigene Datei, weil der Kreis in drei Zustaenden steht (Ring, zugeschnittene
 * Zeile, waagerechte Reihe) und dabei seine Lage nur ueber `x`/`y` bekommt —
 * die Rechnung steht in `ringLayout.ts`. Lange Halten legt ein Minus zum
 * Entfernen darueber.
 */

export function RingNode({
  stop,
  x,
  y,
  labelWidth,
  small,
  compact,
  selected,
  goal,
  dimmed,
  removing,
  onRemove,
  active,
  source,
  targeting,
  snapped,
  onDown,
  onTap,
}: {
  stop: Stop;
  /** Position in Prozent der Buehne — Ring oder (zugeklappt) Zeile. */
  x: number;
  y: number;
  /** Zugeklappte Zeile: dort steht nur der Name, kein Ort darunter. */
  compact: boolean;
  /** Zugeklappt: Breite eines Platzes in der Zeile, damit die Namen passen. */
  labelWidth?: number;
  /** Zugeklappt: etwas kleinerer Kreis, damit alle in die Zeile passen. */
  small?: boolean;
  /** Halt der angezeigten Suche: bleibt eingekreist. */
  selected?: boolean;
  /** Ziel der Suche: gefuellt blau, Start bleibt hell (wie in der Perlenkette). */
  goal?: boolean;
  /** Nicht Teil der angezeigten Suche: tritt hinter den Faden zurueck. */
  dimmed?: boolean;
  /** Nach langem Halten: Minus zum Entfernen zeigen. */
  removing?: boolean;
  onRemove?: () => void;
  active: boolean;
  /** Aus diesem Kreis wird gerade gezogen (Ring wie Start/Ziel). */
  source: boolean;
  /** Ueber diesem Kreis steht der Finger beim Ziehen (nur Ring, keine Groesse). */
  targeting: boolean;
  /** Der Faden rastet hier ein (Ring wie Start/Ziel, keine Groesse). */
  snapped: boolean;
  onDown: (event: ReactPointerEvent<HTMLButtonElement>, id: string) => void;
  onTap: (id: string) => void;
}) {
  /*
    Favoriten liegen MIT Orts-Praefix im Speicher („Bozen, Busbahnhof") —
    angezeigt wird wie in der Vorschlagsliste der kurze Name, der Ort steht
    klein darunter. Fehlt `place` (aeltere Eintraege), wird er aus dem Praefix
    gelesen.
  */
  const t = useT();
  const place = stop.place ?? placePrefix(stop.name) ?? "";
  const name = stripPlacePrefix(stop.name, place);
  const label = withPlacePrefix(place, name);
  /*
    Aufgeklappt steht der Ort unter JEDEM Halt, auch unter Bahnhoefen
    (Wunsch 18.12.). Nur in der zugeklappten Zeile entfaellt er, weil dort
    kein Platz ist.
  */
  const placeSinnvoll = !compact;
  /*
    Umrandete/hervorgehobene Kreise bleiben VOR dem Faden (z-[26] > z-[25]):
    der Faden soll zwar ueber normale Kugeln laufen, sich aber unter die
    markierten Start-/Zielkreise legen (Wunsch 17.12.).
  */
  const hervorgehoben = selected || active || source || targeting || snapped || removing;
  /*
    Das Ziel sieht schon WAEHREND der Auswahl blau aus: unter dem Finger
    (targeting) und nach der Wahl (snapped), nicht erst wenn `toId`
    gesetzt ist (gemeldet 18.12.).
  */
  const goalLook = Boolean(goal || targeting || snapped);

  return (
    <div
      data-ring-id={stop.id}
      data-dim={dimmed ? "1" : undefined}
      data-selected={selected || active ? "1" : undefined}
      data-goal={goalLook ? "1" : undefined}
      className={cn("ring-node absolute", dimmed ? DIM_NODE : hervorgehoben ? "z-[26]" : "z-20")}
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      {removing ? (
        <button
          type="button"
          aria-label={`${t("ring.remove")} ${name}`}
          title={t("ring.remove")}
          onClick={onRemove}
          style={{ left: small ? 14 : 17, top: small ? -14 : -17 }}
          className="absolute z-30 grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[var(--cancel)] text-[var(--on-line)] shadow-[var(--shadow-panel)]"
        >
          <Icon name="minus" size={14} />
        </button>
      ) : null}
      <button
        type="button"
        aria-label={label}
        title={label}
        onPointerDown={(event) => onDown(event, stop.id)}
        onClick={() => onTap(stop.id)}
        className={cn(
          RING_NODE_BUTTON,
          small ? "size-10" : "size-12",
          goalLook
            ? active || source || targeting || snapped || selected
              ? RING_NODE_GOAL_HIGHLIGHT
              : RING_NODE_GOAL
            : active || source || targeting || snapped || selected
              ? RING_NODE_HIGHLIGHT
              : RING_NODE_IDLE,
        )}
      >
        <Icon
          name={stopIcon(stop)}
          size={small ? 16 : 20}
          className={goalLook ? "text-[var(--on-line)]" : "text-[var(--brand)]"}
        />
      </button>
      {/*
        Wie in der Vorschlagsliste: Name oben, Ort darunter. Bewusst NICHT
        gekuerzt (mit „…" erkennt man den Halt nicht mehr) — lange Namen
        brechen um, statt zu verschwinden.
      */}
      <div
        className="ring-label absolute left-0 top-7 w-24 -translate-x-1/2 text-center"
        style={labelWidth ? { width: labelWidth } : undefined}
      >
        <p className="text-xs font-semibold leading-tight text-[var(--ink)]">{name}</p>
        {place && placeSinnvoll ? (
          <p className="ring-place text-[0.6875rem] leading-tight text-[var(--ink-muted)]">{place}</p>
        ) : null}
      </div>
    </div>
  );
}
