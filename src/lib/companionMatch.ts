import type { Departure } from "@/domain/departure";
import type { CompanionLeg } from "@/domain/companion";
import { clockDelta, clockMinutes } from "@/domain/companion";

/** Liniennamen tolerant vergleichen ("201" vs. "Bus 201"). */
export function sameLine(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  return left === right || left.endsWith(` ${right}`) || right.endsWith(` ${left}`);
}

/**
 * Passt ein Eintrag der Abfahrtsliste zur Etappe? Linie und Planzeit muessen
 * zusammenpassen — die Linie allein reicht nicht, sie faehrt mehrfach am Tag.
 */
export function matchesDeparture(departure: Departure, leg: CompanionLeg): boolean {
  if (!sameLine(departure.line, leg.line)) return false;
  const target = clockMinutes(leg.from.planned);
  const found = clockMinutes(departure.planned);
  if (target == null || found == null) return true;
  return Math.abs(clockDelta(found, target)) <= 20;
}
