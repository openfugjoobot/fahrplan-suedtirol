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
/**
 * Haltestellennamen kommen als "Ort, Haltestelle" (`Gossensaß (Brenner),
 * Bahnhof Gossensass`). Der Ort steht separat in `place`; in der Liste wäre er
 * sonst doppelt und drängt den eigentlichen Namen ab. Entfernt wird nur ein
 * exakt passendes Präfix, nie ein Teilwort.
 */
function stripPlacePrefix(name: string, place: string): string {
  if (!place) return name;
  const prefix = `${place}, `;
  if (name.length > prefix.length && name.startsWith(prefix)) return name.slice(prefix.length).trim();
  return name;
}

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
      // Straßen und Haltestellen tragen den Ort ("Neumarkt, …") schon im Namen;
      // Adressen bauen ihr Label als "Ort, Straße Hausnummer".
      const placeName = str(ref.place).trim() || str(point.mainLoc).trim();
      const addressLabel = kind === "address" && street && building ? `${street} ${building}` : "";
      const label = addressLabel
        ? placeName && !addressLabel.startsWith(`${placeName},`)
          ? `${placeName}, ${addressLabel}`
          : addressLabel
        : stripPlacePrefix(name, placeName);
      // Hausnummern teilen sich die Straßen-ID (ref.id) — eindeutig ist nur der
      // `stateless`-String. Für alles, was keine Haltestelle ist, ist er die ID.
      const stateless = str(point.stateless).trim();
      const id = kind === "stop" ? str(ref.id || stateless).trim() : stateless || str(ref.id).trim();
      return {
        id,
        /*
          `name` ist der Anzeigename (ohne Ortspräfix, der Ort steht in
          `place`). `fullName` behält den vollständigen EFA-Namen für alles,
          was gespeichert oder geteilt wird: ein Favorit „Busbahnhof“ allein
          wäre nicht zuzuordnen — es gibt vier davon.
        */
        name: label,
        fullName: name,
        place: placeName || undefined,
        coords: coords || undefined,
        modes: modes || undefined,
        kind,
        quality: quality ?? undefined,
      };
    })
    .filter((stop) => stop.name && stop.coords);
}
