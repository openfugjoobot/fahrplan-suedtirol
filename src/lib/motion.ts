/**
 * „Bewegung reduzieren" des Systems — eine Stelle für alle.
 *
 * Dieselbe Abfrage stand sechsmal im Code (Schnellwahl, Favoriten-Kugeln,
 * Kameraführung, Kartenkamera, Landing-Karussell), jede mit eigener
 * Vorsicht gegenüber `matchMedia`. Hier steht sie einmal, mit derselben
 * Antwort auf die Frage „was gilt, wenn es `matchMedia` nicht gibt": dann
 * läuft die Bewegung (so wie im Browser ohne gesetzte Präferenz).
 *
 * `REDUCED_MOTION_QUERY` ist für `useMediaQuery` gedacht, wo die Präferenz
 * *während* der Sitzung wechseln kann (Karussell auf der Landing Page).
 */

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Gilt gerade „Bewegung reduzieren"? Einmalige Abfrage, kein Abo — wer auf
 * Änderungen reagieren muss, nimmt `useMediaQuery(REDUCED_MOTION_QUERY)`.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}
