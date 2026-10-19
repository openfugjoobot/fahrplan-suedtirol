import type { MapPin } from "@/domain/mapPin";
import { arr, asWire, num, str } from "../wire";

/** Map pins from XML_COORD_REQUEST: stops within the radius. */
export function mapPins(payload: unknown): MapPin[] {
  const body = asWire(payload);
  return arr(body.pins)
    .map(asWire)
    .filter((pin) => str(pin.coords).includes(","))
    .map((pin) => {
      const mot = arr(pin.attrs)
        .map(asWire)
        .find((attr) => attr.name === "STOP_MOT_LIST");
      return {
        id: str(pin.stateless || pin.id),
        name: str(pin.desc).trim(),
        place: str(pin.locality).trim(),
        coords: str(pin.coords),
        distance: num(pin.distance) ?? 0,
        mot: str(mot?.value),
      };
    })
    .filter((pin) => pin.id && pin.name);
}
