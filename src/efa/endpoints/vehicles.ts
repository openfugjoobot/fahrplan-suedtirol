import { mapVehicles } from "@/efa/mappers/vehicles";
import type { Vehicle } from "@/domain/vehicle";

/**
 * Abruf des SIRI-VM-Feeds der STA.
 *
 * Eigene Datei statt `client.ts`: `efaGet` spricht das EFA-Wire-Format
 * (itdMessageList, outputFormat=JSON), der Fahrzeug-Feed ist reines SIRI.
 * Zwei Formate in einer Funktion hieße zwei Fehlerbehandlungen in einer.
 */
const DEFAULT_BASE = process.env.SIRI_BASE_URL ?? "https://efa.sta.bz.it/siri-lite";
const TIMEOUT_MS = 8_000;

/**
 * Alle laufenden Fahrzeuge. Wirft bei HTTP-Fehler, Timeout oder kaputtem JSON
 * — der Aufrufer entscheidet, ob das ein 502 wird. Eine leere Liste ist ein
 * gültiges Ergebnis (nachts fährt nichts), kein Fehler.
 */
export async function fetchVehicles(
  options: { base?: string; timeoutMs?: number } = {},
): Promise<Vehicle[]> {
  const base = options.base ?? DEFAULT_BASE;
  const response = await fetch(`${base}/vehicle-monitoring`, {
    // Kein eigenes Accept-Encoding: fetch dekomprimiert gzip selbst, und der
    // Feed ist gzip rund 31 kB statt 362 kB.
    signal: AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`SIRI-VM ${response.status}`);
  }
  return mapVehicles(await response.json());
}
