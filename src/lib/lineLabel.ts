/**
 * Wie eine Linie angezeigt wird — eine Stelle für Abfahrten, Liste, Detail
 * und die Push-Texte des Fahrtbegleiters. Vorher kürzte die Abfahrtsliste
 * selbst (`departures/departureView`), das Badge baute sich parallel sein
 * Zugkürzel, und im Begleiter-Text fehlte die Gattung ganz.
 * Reine Helfer ohne UI — deshalb in `lib/`, damit auch `lib/companionText.ts`
 * (Client UND Server-Push) dieselbe Schreibweise benutzt.
 */

/**
 * EFA nennt Fernzüge "R 17149 Treno regionale"; gezeigt wird die Nummer.
 *
 * Der Punkt in "135.1" oder "355.3" gehört zur Linie (Unterlinie bzw.
 * Ortsbus-Variante), nicht zum Produktnamen. Ohne ihn im Muster blieb im
 * Badge nur "135" stehen.
 */
export function shortLine(line: string): string {
  const match = /^([A-Z]{0,3}\s?\d+(?:\.\d+)*[A-Z]?)/.exec(line);
  return (match?.[1] ?? line).trim() || "—";
}

/**
 * Gattungskürzel eines Zuges für die Anzeige: EFA liefert `symbol` ("REG",
 * "RE", "RB", "IC" …) und `product` ("Regionalzug", "Intercity" …). Bevorzugt
 * das Symbol, sonst eine kurze Ableitung aus dem Produkt.
 */
export function trainPrefix(symbol: string | undefined, product: string): string | null {
  const raw = (symbol ?? "").trim().toUpperCase();
  // Eine reine Zahl ist EFAs Liniennummer (Vinschgaubahn: `symbol: "250"`),
  // keine Gattung — sie darf nicht vor der Zugnummer stehen. Der Mapper setzt
  // für solche Fälle bereits `trainType` ein (siehe `mappers/trip`), das hier
  // ist der Rückfall für schon gespeicherte Begleiter-Ereignisse.
  if (/^\d+$/.test(raw)) return trainFromProduct(product);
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
  return trainFromProduct(product);
}

/** Ersatz für fehlendes/kaputtes Symbol: Gattung aus dem Produktnamen. */
function trainFromProduct(product: string): string | null {
  const name = product.toLowerCase();
  if (name.includes("regionalzug")) return "R";
  if (name.includes("regional")) return "R";
  if (name.includes("intercity")) return "IC";
  if (name.includes("eurocity")) return "EC";
  if (name.includes("s-bahn")) return "S";
  return null;
}
