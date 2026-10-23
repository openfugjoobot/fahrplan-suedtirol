import type { Platform } from "@/domain/stop";
import { arr, asWire, str } from "../wire";

/**
 * Platform areas encode the mode: 0-9 bus, 40-49 cableway, 50-59 train,
 * 90-99 walking (see app.js getPlatformsForStop).
 */
export function mapPlatforms(payload: unknown): Platform[] {
  const body = asWire(payload);
  const structure = asWire(body.stopStructure);

  return arr(structure.stopPoints)
    .map(asWire)
    .map((point) => {
      const x = str(point.x);
      const y = str(point.y);
      return {
        name: str(point.name).trim(),
        area: str(point.area),
        gid: str(point.pointGid || point.gid),
        stopId: str(point.stopID),
        coords: x && y ? `${x},${y}` : undefined,
      };
    })
    .filter((platform) => platform.gid);
}
