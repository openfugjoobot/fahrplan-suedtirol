/**
 * „Folgen": hält ein Fahrzeug in der Bildmitte.
 *
 * Die Position kommt alle paar Sekunden. Zentrieren heißt deshalb NICHT
 * `setCenter` bei jedem Tick: bei 5 s Takt springt das Bild, und jede
 * Fingerbewegung wird sofort überschrieben. Stattdessen gleitet die Karte
 * nach, wenn der Bus aus einem Toleranzkreis um die Mitte läuft — und der
 * Radius ist so gewählt, dass ein kleiner Versatz ruhig bleibt.
 */

export interface FollowOptions {
  /** Toleranz in Pixeln: innerhalb bleibt die Karte stehen. */
  tolerancePx: number;
  /** Gleitdauer in Millisekunden. */
  durationMs: number;
}

export const FOLLOW_DEFAULTS: FollowOptions = {
  /*
    120 px: auf dem Telefon etwa ein Drittel der Breite. Ein Bus, der im
    Standgas zwei Meter rollt, verschiebt das Bild nicht; fährt er los,
    gleitet die Karte nach.
  */
  tolerancePx: 120,
  durationMs: 600,
};

/**
 * Muss die Karte nachziehen?
 *
 * `dx`/`dy` sind der Abstand des Fahrzeugs von der Bildmitte in Pixeln.
 * Ein Achsenwert allein unter der Toleranz zählt nicht — sonst würde ein Bus,
 * der seitlich aus dem Bild läuft, nie nachgeholt, solange er in der Höhe
 * mittig bleibt.
 */
export function needsRecenter(
  dx: number,
  dy: number,
  tolerancePx: number = FOLLOW_DEFAULTS.tolerancePx,
): boolean {
  const abstand = Math.hypot(dx, dy);
  return abstand > tolerancePx;
}

/**
 * „Folgen" beenden: Karte soll da stehen bleiben, wo sie ist.
 *
 * Wird beim Loslassen der Geste und beim Schließen des Popups aufgerufen.
 */
export function shouldStopFollowing(reason: "gesture" | "closed" | "toggle-off"): boolean {
  // Jede Geste am Rand ist ein Widerspruch zum Folgen: wer die Karte schiebt,
  // will woanders hinsehen. Ein Zoom zählt nicht — dabei bleibt das Ziel.
  return reason === "gesture" || reason === "closed" || reason === "toggle-off";
}
