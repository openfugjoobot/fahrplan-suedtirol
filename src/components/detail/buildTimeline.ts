import type { Connection, Leg, StopPoint } from "@/domain/connection";

export type TimelineStep =
  | { kind: "stop"; stop: StopPoint | null; name: string; time: string | null; planned: string | null; role: "start" | "interchange" | "end" }
  | { kind: "ride"; leg: Leg; walking: boolean }
  | { kind: "transfer"; waitMinutes: number };

function minutes(clock: string | null): number | null {
  if (!clock) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function waitBetween(arrival: StopPoint | null, departure: StopPoint | null): number {
  const a = minutes(arrival?.realtime ?? arrival?.planned ?? null);
  const b = minutes(departure?.realtime ?? departure?.planned ?? null);
  if (a == null || b == null) return 0;
  let delta = b - a;
  if (delta < -720) delta += 1440;
  return Math.max(0, delta);
}

/**
 * Wandelt eine Verbindung in eine lineare Abfolge für das Etappen-Diagramm:
 * Halt, Fahrt, Halt — und zwischen zwei Etappen ein Umstieg mit Wartezeit.
 */
export function buildTimeline(connection: Connection): TimelineStep[] {
  const steps: TimelineStep[] = [];
  const legs = connection.legs;

  legs.forEach((leg, index) => {
    const isFirst = index === 0;
    const isLast = index === legs.length - 1;

    steps.push({
      kind: "stop",
      stop: leg.departure,
      name: leg.departure?.name ?? "–",
      time: leg.departure?.realtime ?? leg.departure?.planned ?? null,
      planned: leg.departure?.planned ?? null,
      role: isFirst ? "start" : "interchange",
    });

    steps.push({
      kind: "ride",
      leg,
      walking: isWalking(leg),
    });

    steps.push({
      kind: "stop",
      stop: leg.arrival,
      name: leg.arrival?.name ?? "–",
      time: leg.arrival?.realtime ?? leg.arrival?.planned ?? null,
      planned: leg.arrival?.planned ?? null,
      role: isLast ? "end" : "interchange",
    });

    const next = legs[index + 1];
    // Vom Fußweg direkt in den Bus/Zug ist kein Umstieg — man geht zum Halt.
    // Umstiegsschritte gehören nur zwischen zwei Fahrten.
    if (next && !isWalking(leg) && !isWalking(next)) {
      steps.push({
        kind: "transfer",
        waitMinutes: waitBetween(leg.arrival, next.departure),
      });
    }
  });

  return steps;
}

/** Fußwege tragen keinen Liniennamen und kein Verkehrsmittel. */
/** EFA mode.type für Fußwege: 99 oder 100 (motType fehlt dort). */
const WALK_MODE_TYPES = new Set(["99", "100"]);

/**
 * Fußweg ausschließlich über den EFA-Code (`mode.type`), nicht über den Namen.
 * Dieselbe Regel wie in der Ergebnisliste, damit beide Ansichten übereinstimmen.
 */
export function isWalking(leg: Leg): boolean {
  return Boolean(leg.modeType && WALK_MODE_TYPES.has(leg.modeType));
}
