import { ApiError } from "@/lib/apiClient";

/**
 * Technische Detailzeile unter „Technische Details“ im `StatePanel`.
 *
 * Das Design-Sheet zeigt dort `HTTP 503` — also den Befund, nicht noch einmal
 * den Klartext, der schon in der Beschreibung steht. Ein Fehler ohne
 * Serverantwort (Netz weg) hat weder Code noch Status; dann bleibt seine
 * Meldung.
 */
export function errorDetails(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined;
  if (!(error instanceof ApiError)) return error.message;

  const teile = [error.code, error.status ? `HTTP ${error.status}` : null].filter(Boolean);
  return teile.length > 0 ? teile.join(" · ") : error.message;
}
