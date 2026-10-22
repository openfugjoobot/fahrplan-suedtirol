/**
 * Verkehrsmittel-Filter, wie ihn die Suchmaske anbietet.
 * Wird für Verbindungen UND Abfahrten verwendet, damit beide dieselbe
 * Auswahl verstehen.
 */
export type TransportMode = "train" | "bus" | "cable";

export const ALL_MODES: TransportMode[] = ["train", "bus", "cable"];

/** EFA-Parameter je Modus (offizielles sta_mbk-Widget-Mapping). */
export const MODE_PARAMS: Record<TransportMode, string[]> = {
  train: ["inclMOT_ZUG"],
  bus: ["inclMOT_BUS"],
  cable: ["inclMOT_8"],
};

export function parseModes(raw: string | null | undefined): TransportMode[] | undefined {
  if (!raw) return undefined;
  const wanted = raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry): entry is TransportMode => (ALL_MODES as string[]).includes(entry));
  return wanted.length ? wanted : undefined;
}

/** Leer oder alle drei heißt: kein Filter (EFA-Standard alles). */
export function isUnfiltered(modes: TransportMode[] | undefined): boolean {
  return !modes || modes.length === 0 || modes.length === ALL_MODES.length;
}
