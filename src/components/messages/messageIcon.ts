import type { IconName } from "@/components/ui/Icon";

/**
 * Icon einer Meldung — aus EFAs `type`, NICHT aus dem Text geraten.
 *
 * Der ADDINFO-Endpunkt liefert je Meldung ein `type` (aktiv sind derzeit
 * `stopInfo`, `stopBlocking`, `lineInfo`, `lineBlocking`; `banner` kommt vor,
 * war beim Bau aber nicht aktiv). Dieselbe Einteilung trägt EFA an den
 * Meldungen einer Fahrt im Blocknamen (`stopInfos`, `lineInfos`, `tripInfos`).
 *
 * Zuordnung (mit Ivan abgestimmt, 25.10.):
 *   Haltestelle gesperrt → Kegel   (Absperrung, ohne Worte lesbar)
 *   Haltestelle Info     → Pin
 *   Linie/Fahrt (Info UND Sperre) → Schild („hier ändert sich was“)
 *   Banner  → Megafon      (Ankündigung/Plakat)
 *   unbekannt → Warn-Dreieck
 */
export function messageIcon(type?: string | null): IconName {
  // Blocknamen kommen im Plural ("stopInfos") — auf die Einzahl bringen.
  const key = String(type ?? "").trim().toLowerCase().replace(/s$/, "");
  switch (key) {
    case "stopblocking":
    case "blocking":
      return "traffic-cone";
    case "banner":
      return "megaphone";
    case "stopinfo":
      return "map-pin";
    case "lineinfo":
    case "lineblocking":
    case "tripinfo":
      return "construction";
    default:
      // Alles Unbekannte: Warn-Dreieck statt eines nichtssagenden ℹ.
      return "triangle-alert";
  }
}
