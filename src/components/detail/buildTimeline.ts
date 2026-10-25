import type { Connection, Leg, StopPoint } from "@/domain/connection";

export type TimelineStep =
  | {
      kind: "stop";
      stop: StopPoint | null;
      name: string;
      time: string | null;
      planned: string | null;
      /** Datum (YYYY-MM-DD) des Halts. */
      date: string | null;
      /** Echte Echtzeit vorhanden — nur dann darf „pünktlich" stehen. */
      hasRealtime: boolean;
      role: "start" | "interchange" | "end";
    }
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

/** Zwei Halte gelten als derselbe Ort, wenn Name und Zeit übereinstimmen. */
function samePlace(a: StopPoint | null, b: StopPoint | null): boolean {
  if (!a || !b) return false;
  return a.name.trim() === b.name.trim();
}

/**
 * Wandelt eine Verbindung in eine lineare Abfolge für das Etappen-Diagramm:
 * Halt, Fahrt, Halt — und zwischen zwei Etappen ein Umstieg mit Wartezeit.
 *
 * Ankunft und Abfahrt am selben Halt erscheinen nur einmal: kommt man zu Fuß
 * an und fährt dort ab (oder umgekehrt), teilen sich beide Etappen einen Knoten.
 */
export function buildTimeline(connection: Connection): TimelineStep[] {
  const steps: TimelineStep[] = [];
  const legs = connection.legs;

  legs.forEach((leg, index) => {
    const isLast = index === legs.length - 1;
    const next = legs[index + 1];

    // Steht hier schon der Ankunftshalt der vorigen Etappe, keinen zweiten Knoten setzen.
    const previous = steps[steps.length - 1];
    const rejoinsPrevious = previous?.kind === "stop" && samePlace(previous.stop, leg.departure);
    if (!rejoinsPrevious) {
      steps.push({
        kind: "stop",
        stop: leg.departure,
        name: leg.departure?.name ?? "–",
        time: leg.departure?.realtime ?? leg.departure?.planned ?? null,
        planned: leg.departure?.planned ?? null,
        date: leg.departure?.date ?? null,
        hasRealtime: Boolean(leg.departure?.realtime),
        role: index === 0 ? "start" : "interchange",
      });
    }

    steps.push({
      kind: "ride",
      leg,
      walking: isWalking(leg),
    });

    const rejoinNext = Boolean(next && samePlace(leg.arrival, next.departure));
    if (!rejoinNext) {
      steps.push({
        kind: "stop",
        stop: leg.arrival,
        name: leg.arrival?.name ?? "–",
        time: leg.arrival?.realtime ?? leg.arrival?.planned ?? null,
        planned: leg.arrival?.planned ?? null,
        date: leg.arrival?.date ?? null,
        hasRealtime: Boolean(leg.arrival?.realtime),
        role: isLast ? "end" : "interchange",
      });
    }

    // Vom Fußweg direkt in den Bus/Zug ist kein Umstieg — man geht zum Halt.
    // Umstiegsschritte gehören nur zwischen zwei Fahrten.
    if (next && !isWalking(leg) && !isWalking(next)) {
      steps.push({
        kind: "transfer",
        waitMinutes: waitBetween(leg.arrival, next.departure),
      });
    }
  });

  // Der letzte Halt ist das Ziel, auch wenn er zuvor schon einmal stand.
  const lastStop = [...steps].reverse().find((step) => step.kind === "stop");
  if (lastStop && lastStop.kind === "stop") lastStop.role = "end";
  const firstStop = steps.find((step) => step.kind === "stop");
  if (firstStop && firstStop.kind === "stop") firstStop.role = "start";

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
