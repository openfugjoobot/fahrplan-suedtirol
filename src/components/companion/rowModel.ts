import type {
  CompanionLeg,
  CompanionState,
  CompanionStopRef,
} from "@/domain/companion";
import {
  companionStopRadius,
  metersBetween,
  shiftClock,
  stopIndexOf,
} from "@/domain/companion";
import type { TripStop } from "@/domain/connection";
import type { CompanionController, CompanionLive, CompanionPosition } from "@/hooks/useCompanion";
import { parseCoords } from "@/lib/coords";

/**
 * Die Zeilen einer Etappe: welche Halte, in welcher Reihenfolge, mit welchem
 * Status.
 *
 * Vorher lag das mitten in `CompanionView` (1.950 Zeilen) zwischen JSX — die
 * Regeln waren nur ueber die Ansicht pruefbar, obwohl sie aus Fehlermeldungen
 * entstanden sind (Kette springt zu frueh vor, Etappenziel als grauer Punkt,
 * Fussweg endet als „naechster Halt"). Hier sind sie reine Rechnung: Zustand
 * rein, Zeilen raus.
 *
 * Was die Zeile **aussieht** (Knoten, Farben, Achse), bleibt in der Ansicht.
 */

export type RowStatus =
  | "passed"
  | "current"
  | "next"
  | "destination"
  | "start"
  | "planned";

export interface Row {
  id?: string;
  name: string;
  platform: string | null;
  planned: string | null;
  actual: string | null;
  delayMin: number | null;
  coords?: string;
  skipped?: boolean;
  status: RowStatus;
}

export type LegStatus = "done" | "active" | "next" | "planned" | "cancelled";

/** Welcher Knoten zu einem Zeilenstatus gehoert (Darstellung, aber eine Regel). */
export type NodeRole =
  | "start"
  | "destination"
  | "interchange"
  | "next"
  | "passed"
  | "planned";

/** Zeile aus dem Plan — ohne Live-Verlauf. */
export function planStop(stop: CompanionStopRef): Row {
  return {
    id: stop.id,
    name: stop.name,
    platform: stop.platform ?? null,
    planned: stop.planned ?? null,
    actual: null,
    delayMin: null,
    coords: stop.coords,
    skipped: stop.skipped,
    status: "planned",
  };
}

/**
 * Halt, an dem das Geraet laut Ortung gerade steht: naechster Halt im
 * Fangbereich (60 m, bei ungenauer Ortung groesser). Frueher lag der Umkreis
 * bei 500 m — dadurch sprang die Kette schon Hunderte Meter vor dem Halt auf
 * den naechsten und zeigte Standort und Folghalt zu frueh (gemeldet 19.12.).
 * Ausserhalb des Fangbereichs bleibt die Zeitrechnung (Planzeit plus
 * Verspaetung) ueber `state.progressIndex`.
 */
export function gpsStopIndex(rows: Row[], position: CompanionPosition | null): number | null {
  if (!position) return null;
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  rows.forEach((row, index) => {
    const coords = parseCoords(row.coords);
    if (!coords) return;
    const distance = metersBetween(position, coords);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  const radius = companionStopRadius(position.accuracy);
  return best >= 0 && bestDistance <= radius ? best : null;
}

/**
 * Halte einer Etappe: live, sobald der Verlauf der aktiven Etappe da ist,
 * sonst aus dem Plan. Die Statuswerte (gefahren/aktuell/naechster/Ziel)
 * kommen aus dem Zustand — dieselbe Quelle wie die Meldungen.
 */
export function rowsFor(
  leg: CompanionLeg,
  state: CompanionState,
  live: CompanionLive | null = null,
  position: CompanionPosition | null = null,
): Row[] {
  const isActive = leg.index === state.legIndex;
  let rows: Row[] = [];
  let offset = 0;

  if (isActive && live && live.legIndex === leg.index && live.run.stops.length > 0) {
    const from = stopIndexOf(live.run.stops, leg.from);
    const to = stopIndexOf(live.run.stops, leg.to, Math.max(0, from));
    if (from >= 0) {
      const slice = live.run.stops.slice(from, to >= 0 ? to + 1 : undefined);
      offset = from;
      rows = slice.map((stop: TripStop) => ({
        id: stop.id,
        name: stop.name,
        platform: stop.platform ?? null,
        planned: stop.time,
        actual: shiftClock(stop.time, stop.delayMin),
        delayMin: stop.delayMin,
        coords: stop.coords,
        skipped: stop.skipped,
        status: "planned",
      }));
    }
  }

  if (rows.length === 0) {
    const stops = leg.stops?.length ? leg.stops : [leg.from, leg.to];
    rows = stops.map(planStop);
  }

  const last = rows.length - 1;
  return rows.map((row, index) => {
    let status: RowStatus;
    if (isActive && state.phase === "riding") {
      const near = gpsStopIndex(rows, position);
      /*
        Im Fangbereich eines Halts bleibt dieser noch der naechste Halt: auf
        der Kette ruecken wir erst vor, wenn der Radius wieder verlassen ist
        (gemeldet 19.12.). Fuer das Endziel gilt die Sonderregel nicht, dort
        bleibt die Zielmarkierung wie bisher.
      */
      const current =
        near != null
          ? near < last
            ? Math.max(0, near - 1)
            : near
          : Math.max(0, Math.min(last, state.progressIndex - offset));
      if (current >= last) {
        status = index === last ? "destination" : "passed";
      } else if (index < current) {
        status = "passed";
      } else if (index === current) {
        status = "current";
      } else if (index === current + 1) {
        status = "next";
      } else {
        status = index === last ? "destination" : "planned";
      }
    } else if (leg.index < state.legIndex || state.phase === "done") {
      status = index === last ? "destination" : "passed";
    } else {
      status = index === 0 ? "start" : index === last ? "destination" : "planned";
    }
    return { ...row, status };
  });
}

/** Status einer Etappe in der Etappenwahl (Kette am Fuss). */
export function legStatus(leg: CompanionLeg, state: CompanionState): LegStatus {
  if (leg.index < state.legIndex || state.phase === "done") return "done";
  if (leg.index > state.legIndex) return "planned";
  if (state.phase === "cancelled") return "cancelled";
  return state.phase === "riding" ? "active" : "next";
}

export function roleOfRow(status: RowStatus): NodeRole {
  if (status === "start") return "start";
  /*
    Der als „current" gefuehrte Halt steht vor dem Standort-Marker in der
    Kette, ist also bereits hinter der Position — darum dieselbe volle graue
    Kugel wie „passed" (gemeldet 20.12.).
  */
  if (status === "current") return "passed";
  if (status === "next") return "next";
  if (status === "destination") return "destination";
  if (status === "passed") return "passed";
  return "planned";
}

/**
 * Uhrzeit fuer die Reiseuebersicht: die effektive Zeit (Plan + Verspaetung),
 * wenn der Live-Verlauf dieser Etappe vorliegt. Sonst die Planzeit.
 */
export function summaryClock(
  leg: CompanionLeg | undefined,
  stop: CompanionStopRef | undefined,
  live: CompanionLive | null,
  last: boolean,
): string | null {
  const planned = stop?.planned ?? null;
  if (!leg || !live || live.legIndex !== leg.index) return planned;
  const found = stop?.id ? live.run.stops.find((entry) => entry.id === stop.id) : undefined;
  const target = found ?? (last ? live.run.stops[live.run.stops.length - 1] : live.run.stops[0]);
  return shiftClock(target?.time ?? planned, target?.delayMin ?? null) ?? planned;
}

/**
 * Anteil der Fahrt, der hinter uns liegt — fuer den Balken in der Uebersicht.
 *
 * Zaehlt gefahrene Halte der aktuellen Etappe und setzt sie ins Verhaeltnis
 * aller Etappen. „done" ist 1, vor dem ersten Halt 0.
 */
export function journeyProgress(
  plan: NonNullable<CompanionController["plan"]>,
  state: CompanionState,
  live: CompanionLive | null = null,
  position: CompanionPosition | null = null,
): number {
  if (plan.legs.length === 0) return 0;
  if (state.phase === "done") return 1;
  const leg = plan.legs[state.legIndex];
  if (!leg) return 0;
  const rows = rowsFor(leg, state, live, position);
  const reached = rows.filter((row) => row.status === "passed" || row.status === "current").length;
  const fraction = rows.length > 0 ? reached / rows.length : 0;
  return Math.min(1, (state.legIndex + fraction) / plan.legs.length);
}
