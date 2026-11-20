/**
 * Fahrpreis-Typen — geteilt zwischen Server (Use-Case) und Client (Hook/Komponente).
 *
 * Liegen in `domain/`, weil beide Schichten sie brauchen: der Use-Case
 * `server/usecases/fares.ts` erzeugt sie, der Hook `hooks/useFares.ts` und
 * die Komponente `components/results/FareSheet.tsx` konsumieren sie.
 */

export interface FarePrice {
  /** Betrag in Euro, z. B. 10.5. */
  value: number;
  currency: string;
}

/** Grobe Art des Fahrscheins — die Anzeige unterscheidet nur danach. */
export type FareKind = "single" | "valuecard" | "pass" | "family" | "day" | "other";

export interface FareTicket {
  /**
   * Name des Dienstes, z. B. "Einzelfahrschein". NICHT zur Anzeige nutzen:
   * der Dienst antwortet je nach internem Cache-Zustand in wechselnder
   * Sprache. Die Anzeige kommt aus `kind` und den eigenen Sprachdateien.
   */
  name: string;
  /** SKU des Produkts, z. B. "BERGBAHN.TICKET.STADTTARIF.1FAHRT.ERWACHSENE". */
  sku: string;
  price: FarePrice | null;
  /** Einordnung fuer die Anzeige, siehe `fareCategory`. */
  kind: FareKind;
}

export interface FareResult {
  tickets: FareTicket[];
  /** Zone am Start, falls vorhanden — fuer die Fehlersuche. */
  originZone: string | null;
  destinationZone: string | null;
}
