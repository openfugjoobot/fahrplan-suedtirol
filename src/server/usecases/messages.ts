import { fetchMessages } from "@/efa/endpoints/addInfo";
import type { TrafficMessage } from "@/domain/message";
import { cache, TTL } from "../cache";

export async function getMessages(): Promise<TrafficMessage[]> {
  return cache.wrap("messages:all", TTL.messages, fetchMessages);
}
