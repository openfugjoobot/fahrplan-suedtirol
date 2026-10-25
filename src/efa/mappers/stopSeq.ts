import type { TripRun } from "@/domain/departure";
import { asWire, str } from "../wire";
import { parseSequence } from "./tripStop";

/**
 * Antwort von `XML_STOPSEQCOORD_REQUEST`: die ganze Fahrt.
 *
 * Aufbau:
 * - `stopSeqCoords.params.stopSeq`  alle Halte in Fahrtrichtung
 *   (Name, Ort, Steig, `ref.coords`, `ref.arrDateTime`/`depDateTime`,
 *   `ref.arrDelay`/`depDelay`, `ref.arrValid`/`depValid`)
 * - `stopSeqCoords.params.mode`     die Linie (Name, Ziel, `diva.tripCode`)
 * - `stopSeqCoords.coords.path`     die Fahrspur als "lon,lat lon,lat …"
 *
 * Ohne gueltigen `tripCode` im Aufruf kommt eine leere `stopSeq` zurueck —
 * das ist ein leeres Ergebnis, kein Fehler, deshalb bleibt es hier bei einer
 * leeren Liste statt einer Ausnahme.
 */
export function mapTripRun(payload: unknown): TripRun {
  const body = asWire(payload);
  const stopSeqCoords = asWire(body.stopSeqCoords);
  const params = asWire(stopSeqCoords.params);
  const mode = asWire(params.mode);
  const coords = asWire(stopSeqCoords.coords);
  return {
    destination: str(mode.destination).trim() || null,
    lineName: str(mode.name).trim() || null,
    stops: parseSequence(params.stopSeq),
    // Leerer Pfad heisst: keine Spur vorhanden (z. B. sehr kurze Fahrt).
    path: str(coords.path).trim() || null,
  };
}
