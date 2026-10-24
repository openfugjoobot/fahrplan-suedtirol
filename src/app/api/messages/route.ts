import { getMessages } from "@/server/usecases/messages";
import { cachedJson, upstreamError } from "@/lib/http";
import { TTL } from "@/server/cache";

export async function GET() {
  try {
    return cachedJson({ items: await getMessages() }, TTL.messages);
  } catch (error) {
    return upstreamError(error);
  }
}
