import type { Stop, StopKind } from "@/domain/stop";
import { arr, asWire, num, str } from "../wire";
import { placePrefix } from "@/lib/efaPlace";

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

  const entries = list.map(asWire);

  /*
    Ortsnamen deutsch: EFA liefert auf Haltestellen (`anyType: "stop"`) das
    Feld `mainLoc` mit dem deutschen Gemeindenamen ("Eppan an der
    Weinstraße", "Kastelbell-Tschars"), während Straßen und POIs nur den
    italienischen Ort im `ref.place` tragen ("Bressanone"). Beide hängen über
    `omc` (Gemeindeschlüssel) zusammen — der deutsche Name wird daher aus den
    Haltestellen DIESER Antwort übernommen, ohne eigene Zuordnungstabelle.
  */
  const germanByOmc = new Map<string, Map<string, number>>();
  for (const point of entries) {
    if (str(point.anyType).trim() !== "stop") continue;
    const ref = asWire(point.ref);
    const omc = str(ref.omc).trim();
    const place = str(point.mainLoc).trim() || str(ref.place).trim();
    if (!omc || !place) continue;
    const counts = germanByOmc.get(omc) ?? new Map<string, number>();
    counts.set(place, (counts.get(place) ?? 0) + 1);
    germanByOmc.set(omc, counts);
  }
  /** Häufigster Haltestellen-Ort einer Gemeinde — der deutsche Name. */
  const germanPlaceFor = (omc: string): string | undefined => {
    const counts = germanByOmc.get(omc);
    if (!counts) return undefined;
    let best: string | undefined;
    let bestCount = 0;
    for (const [place, count] of counts) {
      if (count > bestCount) {
        best = place;
        bestCount = count;
      }
    }
    return best;
  };

  return entries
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
      /*
        Der Ort steht in EFA mal im Namenspräfix ("Bozen, Bahnhof Bozen"), mal
        separat in `ref.place`/`mainLoc`. Beide werden unverändert übernommen —
        EFA liefert hier für einzelne Einträge (v. a. Straßen/POIs) die
        italienische Fassung; ohne belastbare Quelle wird nichts übersetzt.
      */
      const namePrefix = placePrefix(name);
      const mainLoc = str(point.mainLoc).trim();
      const refPlace = str(ref.place).trim();
      /** Erster nicht-leerer Wert — `??` würde leere Strings durchlassen. */
      const first = (...values: string[]): string => values.find((value) => value.length > 0) ?? "";
      /*
        Ortswahl je Art:
        - Haltestelle: Namenspräfix, sonst `mainLoc` (deutsche Gemeinde), erst
          zuletzt `ref.place`. EFA legt dort auch bei Haltestellen gelegentlich
          die italienische Fassung ab ("Bressanone" statt "Brixen"), während
          `mainLoc` den deutschen Namen im selben Objekt mitliefert.
        - Straße/POI/Adresse: deutsche Gemeinde der Haltestellen derselben
          `omc` zuerst (dort steht bei diesen Arten der italienische Ort), dann
          eigener Präfix, `mainLoc`, `ref.place`.
      */
      const placeName =
        kind === "stop"
          ? first(namePrefix ?? "", mainLoc, refPlace)
          : first(germanPlaceFor(str(ref.omc).trim()) ?? "", namePrefix ?? "", mainLoc, refPlace);
      const addressLabel = kind === "address" && street && building ? `${street} ${building}` : "";
      // Fürs Anzeigen den ORIGINALEN Präfix entfernen — sonst bliebe das
      // italienische „Bolzano, “ vor dem Namen stehen.
      const withoutPlace = addressLabel
        ? addressLabel
        : stripPlacePrefix(name, namePrefix ?? placeName);
      const label =
        addressLabel && placeName && !addressLabel.startsWith(`${placeName},`)
          ? `${placeName}, ${addressLabel}`
          : withoutPlace;
      // Hausnummern teilen sich die Straßen-ID (ref.id) — eindeutig ist nur der
      // `stateless`-String. Für alles, was keine Haltestelle ist, ist er die ID.
      const stateless = str(point.stateless).trim();
      const id = kind === "stop" ? str(ref.id || stateless).trim() : stateless || str(ref.id).trim();
      return {
        id,
        /*
          `name` ist der Anzeigename (ohne Ortspräfix, der Ort steht in
          `place`). `fullName` behält den vollständigen (deutschen) Namen für
          alles, was gespeichert oder geteilt wird: ein Favorit „Busbahnhof“
          allein wäre nicht zuzuordnen — es gibt vier davon.
        */
        name: label,
        fullName: placeName && !label.startsWith(`${placeName}, `) ? `${placeName}, ${label}` : label,
        place: placeName || undefined,
        coords: coords || undefined,
        modes: modes || undefined,
        kind,
        quality: quality ?? undefined,
      };
    })
    .filter((stop) => stop.name && stop.coords);
}
