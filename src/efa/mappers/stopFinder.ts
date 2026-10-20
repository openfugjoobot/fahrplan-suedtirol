import type { Stop, StopKind } from "@/domain/stop";
import { arr, asWire, num, str } from "../wire";

const KIND_BY_ANY_TYPE: Record<string, StopKind> = {
  stop: "stop",
  address: "address",
  singlehouse: "address",
  street: "street",
  poi: "poi",
};

/**
 * Stop finder results (`XML_STOPFINDER_REQUEST` mit `odvSugMacro=true`).
 * EFA liefert Haltestellen, Adressen, Straßen und POIs in einer Liste; jede
 * Art bekommt hier ihren `kind` und ihre `quality`, damit die UI gruppieren
 * und sortieren kann. Punkte ohne brauchbare Koordinate oder ID fallen weg.
 */
export function mapStops(payload: unknown): Stop[] {
  const body = asWire(payload);
  const finder = asWire(body.stopFinder);
  // Mit Macro ist `points` eine Liste; ohne Macro ein Objekt mit `point`.
  const points = asWire(finder.points);
  const list = Array.isArray(finder.points) ? finder.points : arr(points.point);

  return list
    .map(asWire)
    .map((point) => {
      const ref = asWire(point.ref);
      const anyType = str(point.anyType).trim();
      const kind = KIND_BY_ANY_TYPE[anyType] ?? "stop";
      const building = str(point.buildingNumber).trim();
      const street = str(point.street).trim();
      const name = str(point.name).trim();
      const coords = str(ref.coords);
      const quality = num(point.quality);
      const modes = str(point.modes);
      // Straßen tragen im Namen schon den Ort; Adressen aus `street` + Hausnummer bauen.
      const label = kind === "address" && street && building ? `${street} ${building}` : name;
      // Hausnummern teilen sich die Straßen-ID (ref.id) — eindeutig ist nur der
      // `stateless`-String. Für alles, was keine Haltestelle ist, ist er die ID.
      const stateless = str(point.stateless).trim();
      const id = kind === "stop" ? str(ref.id || stateless).trim() : stateless || str(ref.id).trim();
      return {
        id,
        name: label,
        place: str(ref.place).trim() || str(point.mainLoc).trim() || undefined,
        coords: coords || undefined,
        modes: modes || undefined,
        kind,
        quality: quality ?? undefined,
      };
    })
    .filter((stop) => stop.name && stop.coords);
}
