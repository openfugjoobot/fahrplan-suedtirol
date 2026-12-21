/**
 * Gerätekompass über die Device-Orientation-Events (Magnetometer).
 *
 * Die Winkel-Konventionen sind die Falle: `alpha` ist die Drehung um die
 * Erdachse (Z), der Kurs ist deshalb `360 - alpha` — das gilt für die absolute
 * Quelle (`deviceorientationabsolute`, `absolute: true`). iOS liefert mit
 * `webkitCompassHeading` dagegen direkt den Kurs der Geräteoberseite, dreht
 * aber nicht für die Bildschirmausrichtung; beide Wege werden deshalb um den
 * `screen.orientation.angle` ergänzt, damit die Nadel im Querformat nicht um
 * 90° daneben zeigt.
 *
 * `heading` ist der Kurs in Grad, 0 = Norden, im Uhrzeigersinn — also die
 * Richtung, in die die Oberkante des Bildschirms zeigt. Reine Funktionen ohne
 * React, damit sie testbar bleiben; das Abonnieren der Events steckt in
 * `useDeviceHeading`.
 */

/** Kurs auf 0–360 normieren. */
export function normalizeHeading(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Die Felder, die wir von einem Orientierungs-Event brauchen. */
export interface OrientationLike {
  /** Nur bei absoluter Quelle steht der Kurs in Bezug zu Norden. */
  absolute?: boolean;
  alpha: number | null;
  /** iOS liefert den Kurs der Geräteoberseite direkt. */
  webkitCompassHeading?: number | null;
}

/** Drehung der Bildschirmausrichtung (0 im Hochformat), als Zahl aus dem DOM. */
export function screenAngle(): number {
  if (typeof window === "undefined") return 0;
  const angle = window.screen?.orientation?.angle;
  if (typeof angle === "number" && Number.isFinite(angle)) return angle;
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return typeof legacy === "number" && Number.isFinite(legacy) ? legacy : 0;
}

/**
 * Kurs aus dem absoluten `alpha` rechnen. Ohne Sensorwert `null` — der
 * Aufrufer entscheidet dann, ob die Nadel leer bleibt oder die Karte als
 * Ersatzausrichtung dient.
 */
export function headingFromAbsoluteAlpha(
  alpha: number | null | undefined,
  angle = screenAngle(),
): number | null {
  if (typeof alpha !== "number" || !Number.isFinite(alpha)) return null;
  return normalizeHeading(360 - alpha + angle);
}

/**
 * Kurs aus einem `deviceorientation`-Event lesen: iOS direkt
 * (`webkitCompassHeading`), sonst nur, wenn der Wert absolut ist — die relative
 * Quelle hat keinen Nordbezug und würde eine falsche Nadel zeigen.
 */
export function headingFromOrientationEvent(
  event: OrientationLike,
  angle = screenAngle(),
): number | null {
  const compass = event.webkitCompassHeading;
  if (typeof compass === "number" && Number.isFinite(compass)) {
    return normalizeHeading(compass + angle);
  }
  if (!event.absolute) return null;
  return headingFromAbsoluteAlpha(event.alpha, angle);
}

/** Ein Gerätesensor ist überhaupt vorhanden (Desktop meist nicht). */
export function compassSupported(): boolean {
  return typeof window !== "undefined" && "DeviceOrientationEvent" in window;
}

/**
 * Erlaubnis anfragen — muss aus einer Nutzergeste kommen (iOS), sonst lehnt
 * Safari ab. Browser ohne `requestPermission` brauchen keine Zustimmung.
 *
 * Nur ein ausdrueckliches `"denied"` blockiert: manche Browser antworten mit
 * dem rohen Berechtigungszustand (`"prompt"`). Ihn wie eine Ablehnung zu
 * behandeln liess die Sensoren nie abonnieren — der Kompass blieb leer, obwohl
 * das Geraet liefern kann (im E2E gemessen 21.12.).
 */
export async function requestCompassPermission(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const ctor = window.DeviceOrientationEvent as unknown as
    | { requestPermission?: () => Promise<string> }
    | undefined;
  if (ctor && typeof ctor.requestPermission === "function") {
    try {
      return (await ctor.requestPermission()) !== "denied";
    } catch {
      return false;
    }
  }
  return true;
}
