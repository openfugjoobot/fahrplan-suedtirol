import type { Departure } from "@/domain/departure";

/**
 * Stabiler Key für eine Abfahrtszeile.
 *
 * Vorher stand der Listen-Index im Key. Der 30-s-Poll entfernt oben eine
 * Abfahrt, damit verschieben sich alle Indizes darunter, React mountet die
 * Zeilen neu — und jede spielt ihre Eintrittsanimation noch einmal ab. Der Key
 * darf sich nur ändern, wenn es eine andere Fahrt ist.
 */
export function departureKey(departure: Departure): string {
  const fahrt = departure.tripKey
    ? departure.tripKey
    : `${departure.line}-${departure.planned ?? ""}-${departure.destination}`;
  return departure.stopId ? `${fahrt}-${departure.stopId}` : fahrt;
}
