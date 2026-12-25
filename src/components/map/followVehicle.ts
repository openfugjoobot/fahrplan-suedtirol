/**
 * „Folgen": hält ein Fahrzeug in der Bildmitte.
 *
 * Die Position kommt alle paar Sekunden. Zentrieren heißt deshalb NICHT
 * `setCenter` bei jedem Tick: bei 5 s Takt springt das Bild, und jede
 * Fingerbewegung wird sofort überschrieben. Stattdessen fährt die Karte nach,
 * wenn der Bus aus einem Toleranzkreis um die Mitte läuft — als ganz normale
 * Fahrt (MapLibres Vorgaben, wie der Standort-Knopf), deren Dauer sich aus der
 * Strecke ergibt. Der Radius ist so gewählt, dass ein kleiner Versatz ruhig
 * bleibt.
 */

export interface FollowOptions {
  /** Toleranz in Pixeln: innerhalb bleibt die Karte stehen. */
  tolerancePx: number;
}

export const FOLLOW_DEFAULTS: FollowOptions = {
  /*
    120 px: auf dem Telefon etwa ein Drittel der Breite. Ein Bus, der im
    Standgas zwei Meter rollt, verschiebt das Bild nicht; fährt er los,
    gleitet die Karte nach.
  */
  tolerancePx: 120,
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
