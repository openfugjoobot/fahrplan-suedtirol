import type { Vehicle } from "@/domain/vehicle";

/**
 * Welches Fahrzeug ist gerade "offen"?
 *
 * Der Fehler vom 12.11.: Sobald ein Fahrzeug in EINEM Tick fehlte (Feed
 * liefert es nicht mit), wurde das Popup geschlossen und `popupRef` geleert —
 * `openId` blieb aber stehen. Der naechste Tipp fand dann "id gleich" und
 * oeffnete nie wieder ein Popup. Diese Regel ist die einzige Wahrheit dafuer,
 * welches Fahrzeug das Popup traegt.
 */

export interface OpenResolution {
  /** Fahrzeug, das das Popup traegt (auch wenn es in diesem Tick fehlt). */
  vehicle: Vehicle | null;
  /** Popup schliessen, weil die Fahrt dauerhaft weg ist. */
  forget: boolean;
}

/** Wie oft ein Fahrzeug in Folge fehlen darf, bevor das Popup zugeht. */
export const MISSING_TICKS_LIMIT = 3;

export function resolveOpenVehicle(
  openId: string | null,
  vehicles: Vehicle[],
  lastKnown: Vehicle | null,
  missingTicks: number,
): OpenResolution {
  if (!openId) return { vehicle: null, forget: missingTicks > 0 };
  const found = vehicles.find((v) => v.id === openId);
  if (found) return { vehicle: found, forget: false };
  if (missingTicks + 1 >= MISSING_TICKS_LIMIT) return { vehicle: null, forget: true };
  // Ein Aussetzer: das zuletzt bekannte Fahrzeug bleibt am Popup.
  return { vehicle: lastKnown, forget: false };
}
