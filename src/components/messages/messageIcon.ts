import type { IconName } from "@/components/ui/Icon";

/**
 * Icon einer Meldung — aus EFAs `type`, NICHT aus dem Text geraten.
 *
 * Der ADDINFO-Endpunkt liefert je Meldung ein `type`:
 *   stopInfo | stopBlocking | lineInfo | lineBlocking
 * Dieselbe Einteilung trägt EFA auch an den Meldungen einer Fahrt: dort steht
 * sie im Blocknamen (`stopInfos`, `lineInfos`, `tripInfos`).
 *
 * Vorher wurde hier über Wortlisten geraten (Bauarbeiten → construction,
 * Verspätung → timer …). Das traf zwar oft, war aber geraten; die Einteilung
 * kommt vollständig vom Server.
 */
export function messageIcon(type?: string | null): IconName {
  // Blocknamen kommen im Plural ("stopInfos") — auf die Einzahl bringen.
  const key = String(type ?? "").trim().toLowerCase().replace(/s$/, "");
  switch (key) {
    case "stopblocking":
    case "lineblocking":
    case "blocking":
      return "ban"; // Sperre: Haltestelle oder Linie
    case "stopinfo":
      return "map-pin"; // Meldung zur Haltestelle
    case "lineinfo":
    case "tripinfo":
      return "route"; // Meldung zur Linie bzw. Fahrt
    default:
      return "info"; // unbekannter Typ: neutrale Kennzeichnung
  }
}
