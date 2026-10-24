import { getPlatforms } from "@/server/usecases/mapPins";
import { cachedJson, upstreamError } from "@/lib/http";
import { TTL } from "@/server/cache";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  try {
    return cachedJson({ platforms: await getPlatforms(id) }, TTL.platforms);
  } catch (error) {
    return upstreamError(error);
  }
}
