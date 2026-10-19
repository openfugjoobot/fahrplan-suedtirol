import type { Connection } from "@/domain/connection";
import type { Stop } from "@/domain/stop";

export interface ShareLinkInput {
  base: string;
  from: Stop | null;
  to: Stop | null;
  date: string;
  time: string;
  arrival: boolean;
  connection: Connection;
}

/**
 * Deep-Link einer Verbindung. Der Empfänger öffnet die App mit derselben
 * Suche — die Parameter liest die App beim Start bereits aus.
 * `connection` bleibt in der Signatur, damit der Aufrufer nicht zwei
 * verschiedene Objekte herumreichen muss.
 */
export function shareUrl({ base, from, to, date, time, arrival }: ShareLinkInput): string {
  const url = new URL(base);
  if (from?.id) url.searchParams.set("from", from.id);
  if (to?.id) url.searchParams.set("to", to.id);
  if (date) url.searchParams.set("date", date);
  if (time) url.searchParams.set("time", time);
  if (arrival) url.searchParams.set("arr", "1");
  return url.toString();
}
