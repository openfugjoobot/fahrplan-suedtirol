/**
 * Wie eine Linie angezeigt wird — eine Stelle für Abfahrten, Liste, Detail
 * und die Push-Texte des Fahrtbegleiters. Vorher kürzte die Abfahrtsliste
 * selbst (`departures/departureView`), das Badge baute sich parallel sein
 * Zugkürzel, und im Begleiter-Text fehlte die Gattung ganz.
 *
 * Reine Helfer ohne UI — deshalb in `lib/`, damit auch `lib/companionText.ts`
 * (Client UND Server-Push) dieselbe Schreibweise benutzt.
 */

/** EFA nennt Fernzüge "R 17149 Treno regionale"; gezeigt wird die Nummer. */
export function shortLine(line: string): string {
  const match = /^([A-Z]{0,3}\s?\d+[A-Z]?)/.exec(line);
  return (match ? match[1] : line).trim() || "—";
}

/**
 * Gattungskürzel eines Zuges für die Anzeige: EFA liefert `symbol` ("REG",
 * "RE", "RB", "IC" …) und `product` ("Regionalzug", "Intercity" …). Bevorzugt
 * das Symbol, sonst eine kurze Ableitung aus dem Produkt.
 */
export function trainPrefix(symbol: string | undefined, product: string): string | null {
  const raw = (symbol ?? "").trim().toUpperCase();
  if (raw) {
    const map: Record<string, string> = {
      REG: "R",
      REGIO: "R",
      RE: "RE",
      RB: "RB",
      IC: "IC",
      EC: "EC",
      RJ: "RJ",
      S: "S",
      SB: "S",
    };
    return map[raw] ?? (raw.length <= 3 ? raw : raw.slice(0, 3));
  }
  const name = product.toLowerCase();
  if (name.includes("regionalzug")) return "R";
  if (name.includes("regional")) return "R";
  if (name.includes("intercity")) return "IC";
  if (name.includes("eurocity")) return "EC";
  if (name.includes("s-bahn")) return "S";
  return null;
}
