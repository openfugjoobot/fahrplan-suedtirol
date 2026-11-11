import { arr, asWire, str } from "../wire";
import { placePrefix, stripPlacePrefix } from "@/lib/efaPlace";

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
    const rawName = str(point.name).trim();
    if (!gid || !rawName) continue;
    /*
      EFA liefert "Ort, Haltestelle" — und `mainLoc` ist der Ort, nur je nach
      Datensatz in der einen oder anderen Sprache. Das Präfix ist der
      verlässlichste Ortsname (ADR 0006: Ortsnamen nur aus EFA), `mainLoc`
      springt ein, wenn der Name keines trägt. Ohne diesen Schnitt stünde im
      Popup „Bozen, Bozen" (im Review aufgefallen).
    */
    const prefix = placePrefix(rawName);
    const firstNonEmpty = (...values: string[]) => values.find((value) => value.length > 0) ?? "";
    const place = firstNonEmpty(prefix ?? "", str(point.mainLoc).trim(), str(ref.place).trim());
    // Präfix nur entfernen, wenn es wirklich davorsteht (stripPlacePrefix
    // prüft auf "Ort, " — bei "Ried (Sterzing), X" bleibt sonst "Ried …").
    const name = firstNonEmpty(stripPlacePrefix(rawName, prefix ?? ""), rawName);
    return { name, place, gid };
  }
  return null;
}
