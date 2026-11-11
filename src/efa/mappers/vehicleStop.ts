import { arr, asWire, str } from "../wire";

/** Ein Halt, wie ihn das Fahrzeug-Popup braucht: Name, Ort, gid. */
export interface VehicleStop {
  name: string;
  place: string;
  /** StopPlace-Kennung (`it:22021:2164`) — für weitere Abfragen. */
  gid: string;
}

/**
 * Stop-Finder-Antwort auf einen `ScheduledStopPoint`-Ref → Haltestelle.
 *
 * `type_sf=any` nimmt den vollen Ref (`X` wird bei `type_sf=stop` abgelehnt,
 * `any` liefert dieselbe Struktur). Der Ref bleibt beim Aufrufer unverändert —
 * hier wird nichts abgeleitet, nur gelesen.
 */
export function mapVehicleStop(payload: unknown): VehicleStop | null {
  const body = asWire(payload);
  const finder = asWire(body.stopFinder);
  const list = Array.isArray(finder.points) ? finder.points : arr(asWire(finder.points).point);

  for (const raw of list) {
    const point = asWire(raw);
    if (str(point.anyType).trim() !== "stop") continue;
    const ref = asWire(point.ref);
    const gid = str(ref.gid).trim();
    const name = str(point.name).trim();
    if (!gid || !name) continue;
    return {
      name,
      place: str(point.mainLoc).trim() || str(ref.place).trim(),
      gid,
    };
  }
  return null;
}
