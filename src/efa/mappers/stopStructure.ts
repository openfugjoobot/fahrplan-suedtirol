import type { Platform } from "@/domain/stop";
import { arr, asWire, str } from "../wire";

/**
 * Platform areas encode the mode: 0-9 bus, 40-49 cableway, 50-59 train,
 * 90-99 walking (see app.js getPlatformsForStop).
 */
export function platformMode(area: string): "bus" | "cableway" | "train" | "walking" | "unknown" {
  const value = Number(area);
  if (!Number.isFinite(value)) return "unknown";
  if (value >= 0 && value <= 9) return "bus";
  if (value >= 40 && value <= 49) return "cableway";
  if (value >= 50 && value <= 59) return "train";
  if (value >= 90 && value <= 99) return "walking";
  return "unknown";
}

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
