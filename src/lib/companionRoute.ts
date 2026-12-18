import type { Connection, StopPoint, TripStop } from "@/domain/connection";
import type { CompanionPlan, CompanionState, CompanionStopRef } from "@/domain/companion";
import { stopIndexOf } from "@/domain/companion";
import type { TripRun } from "@/domain/departure";

function addMinutes(clock: string | null, minutes: number | null): string | null {
  if (!clock || minutes == null) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
  if (!match) return null;
  const total = (Number(match[1]) * 60 + Number(match[2]) + minutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function stopPoint(
  stop: CompanionStopRef | TripStop,
  planned: string | null,
  fallback?: CompanionStopRef,
): StopPoint {
  const delayMin = "delayMin" in stop ? stop.delayMin : null;
  const id = stop.id ?? fallback?.id;
  const name = stop.name || fallback?.name || "";
  const platform = ("platform" in stop ? stop.platform : null) ?? fallback?.platform ?? null;
  const coords = ("coords" in stop ? stop.coords : undefined) ?? fallback?.coords;
  return {
    id,
    name,
    platform,
    planned,
    realtime: addMinutes(planned, delayMin),
    date: null,
    punctuality:
      delayMin == null ? { kind: "unknown" } : { kind: "known", delayMin },
    coords,
    cancelled: false,
  };
}

/**
 * Die aktive Etappe als `Connection` fuer die Karte.
 *
 * Der Begleiter kennt keine vollstaendige Verbindung fuer alle Etappen — die
 * Karte zeigt deshalb genau die Etappe, in der man gerade sitzt. Start, Ziel
 * und Fahrspur kommen aus dem Live-Verlauf, sobald er da ist; vorher aus dem
 * Plan.
 */
export function connectionFromPlan(
  plan: CompanionPlan,
  state: CompanionState,
  live: { legIndex: number; run: TripRun; platform: string | null; cancelled: boolean } | null,
): Connection | null {
  const leg = plan.legs[state.legIndex];
  if (!leg) return null;

  const run = live && live.legIndex === leg.index ? live.run : null;
  let slice: TripStop[] = [];
  if (run && run.stops.length > 0) {
    const from = stopIndexOf(run.stops, leg.from);
    const to = stopIndexOf(run.stops, leg.to, Math.max(0, from));
    if (from >= 0) slice = run.stops.slice(from, to >= 0 ? to + 1 : undefined);
  }

  const departure =
    slice.length > 0
      ? {
          ...stopPoint(slice[0], slice[0].time ?? leg.from.planned ?? null, leg.from),
          cancelled: live?.cancelled ?? false,
        }
      : stopPoint(leg.from, leg.from.planned ?? null);
  const last = slice.length > 0 ? slice[slice.length - 1] : null;
  const arrival = last
    ? stopPoint(last, last.time ?? leg.to.planned ?? null, leg.to)
    : stopPoint(leg.to, leg.to.planned ?? null);
  const intermediateStops: TripStop[] = slice.slice(1, -1);

  return {
    depart: departure.planned ?? leg.from.planned ?? null,
    arrive: arrival.planned ?? leg.to.planned ?? null,
    duration: "",
    interchange: 0,
    legs: [
      {
        line: leg.line,
        product: leg.product,
        destination: leg.direction,
        mot: leg.mot,
        tripKey: leg.tripKey,
        lineStateless: leg.lineStateless,
        durationMin: 0,
        departure,
        arrival,
        intermediateStops,
        path: run?.path ?? undefined,
      },
    ],
  };
}
