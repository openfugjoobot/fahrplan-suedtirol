import type { MapPin } from "@/domain/mapPin";
import { arr, asWire, num, str } from "../wire";
import { placePrefix } from "@/lib/efaPlace";

const NAME_WITH_PLACE = "STOP_NAME_WITH_PLACE";

function attrValue(pin: ReturnType<typeof asWire>, name: string): string {
  const attr = arr(pin.attrs)
    .map(asWire)
    .find((entry) => entry.name === name);
  return str(attr?.value).trim();
}

/** Map pins from XML_COORD_REQUEST: stops within the radius. */
export function mapPins(payload: unknown): MapPin[] {
  const body = asWire(payload);
  const pins = arr(body.pins)
    .map(asWire)
    .filter((pin) => str(pin.coords).includes(","));

  /*
    Erster Durchlauf: Ortsnamen je Gemeinde (`omc`) und je `locality` sammeln.
    EFA schreibt den deutschen Ortsnamen nach `STOP_NAME_WITH_PLACE`
    ("Bozen, Rittner Seilbahn"), während `locality` bei einzelnen Haltestellen
    italienisch ist ("Bolzano"). So bekommen auch Haltestellen ohne
    Ortspräfix den Ort ihrer Nachbarn — ausschließlich aus EFA-Daten dieser
    Antwort, ohne eigene Zuordnungstabelle.
  */
  const byOmc = new Map<string, string>();
  const byLocality = new Map<string, string>();
  for (const pin of pins) {
    const prefix = placePrefix(attrValue(pin, NAME_WITH_PLACE));
    if (!prefix) continue;
    const omc = str(pin.omc).trim();
    if (omc && !byOmc.has(omc)) byOmc.set(omc, prefix);
    const locality = str(pin.locality).trim();
    if (locality && !byLocality.has(locality)) byLocality.set(locality, prefix);
  }

  return pins
    .map((pin) => {
      const mot = arr(pin.attrs)
        .map(asWire)
        .find((attr) => attr.name === "STOP_MOT_LIST");
      const locality = str(pin.locality).trim();
      const omc = str(pin.omc).trim();
      const prefix = placePrefix(attrValue(pin, NAME_WITH_PLACE));
      const place =
        prefix ??
        (omc ? byOmc.get(omc) : undefined) ??
        (locality ? byLocality.get(locality) : undefined) ??
        locality;
      return {
        id: str(pin.stateless || pin.id),
        name: str(pin.desc).trim(),
        place,
        coords: str(pin.coords),
        distance: num(pin.distance) ?? 0,
        mot: str(mot?.value),
      };
    })
    .filter((pin) => pin.id && pin.name);
}
