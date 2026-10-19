import type { Stop } from "@/domain/stop";
import { arr, asWire, str } from "../wire";

/** Stop finder results: stops and addresses share one list, we keep stops. */
export function mapStops(payload: unknown): Stop[] {
  const body = asWire(payload);
  const finder = asWire(body.stopFinder);
  const points = asWire(finder.points);

  return arr(points.point)
    .map(asWire)
    .filter((point) => point.anyType === "stop")
    .map((point) => {
      const ref = asWire(point.ref);
      const coords = str(ref.coords);
      const modes = str(point.modes);
      return {
        id: str(ref.id || point.stateless),
        name: str(point.name).trim(),
        place: str(ref.place).trim() || undefined,
        coords: coords || undefined,
        modes: modes || undefined,
      };
    })
    .filter((stop) => stop.id && stop.name);
}
