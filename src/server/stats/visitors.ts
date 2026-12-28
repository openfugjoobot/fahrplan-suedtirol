import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";
import { dayInRome } from "./time";
import { createStatsStore, statsEnabled, type StatsStore } from "./store";
import { recordVisitor } from "./recorder";

/*
  „Wie viele Leute waren da?“ ohne Personenbezug.

  Gezählt wird nicht die IP, sondern ein HMAC aus IP und Browserkennung mit
  einem Salz, das nur für den laufenden Tag gilt und nach 48 Stunden aus Redis
  verschwindet. Danach ist der Digest nicht mehr zuordenbar. Gespeichert wird
  nicht der Digest, sondern nur ein HyperLogLog — eine Skizze, aus der sich
  die ungefähre Anzahl ablesen lässt, aus der aber kein einzelner Besucher
  rekonstruierbar ist.

  `DNT: 1` und `Sec-GPC: 1` schalten die Zählung ab. Die reinen Anfragezähler
  bleiben davon unberührt: die fallen ohnehin im Server an, ohne jeden Bezug
  zu einer Person.
*/

/** Routen, auf denen ein Mensch sucht — nicht der 5-Sekunden-Poller. */
const VISITOR_ROUTES = new Set([
  "connections",
  "departures",
  "stops",
  "fares",
  "messages",
  "trip-run",
  "companion",
]);

export function countsVisitors(route: string): boolean {
  return VISITOR_ROUTES.has(route);
}

export function visitorOptOut(request: NextRequest): boolean {
  return (
    request.headers.get("dnt") === "1" ||
    request.headers.get("sec-gpc") === "1"
  );
}

/**
 * Adresse des Aufrufers — so, wie der nächste Proxy sie gesehen hat.
 *
 * `x-forwarded-for` ist eine Liste, an die angehängt wird. Nginx hängt mit
 * `$proxy_add_x_forwarded_for` **hinten** an; der erste Eintrag ist damit der,
 * den der Client selbst behauptet. Für die Besucherzählung war das ein Hebel:
 * wer bei jeder Anfrage eine andere Adresse behauptet, zählt als viele
 * Besucher.
 *
 * Deshalb zuerst `x-real-ip` — das setzt der Proxy auf die tatsächliche
 * Verbindungsadresse und überschreibt, was der Client mitschickt. Erst wenn
 * das fehlt, der **letzte** Eintrag von `x-forwarded-for`: der stammt vom
 * nächsten Proxy, nicht vom Client.
 *
 * Grenze: hinter zwei Proxies (CDN *und* Nginx) ist der letzte Eintrag die
 * Adresse des CDN, nicht die des Menschen — dann zählen alle Besucher
 * zusammen. Für Vercel und den Docker-Betrieb mit einem Proxy stimmt es, und
 * die Zahlen sind ohnehin als Untergrenze dokumentiert (ADR 0011).
 */
export function clientAddress(request: NextRequest): string | null {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;

  const forwarded = request.headers.get("x-forwarded-for");
  if (!forwarded) return null;
  const eintraege = forwarded
    .split(",")
    .map((teil) => teil.trim())
    .filter(Boolean);
  return eintraege.at(-1) ?? null;
}

export function visitorDigest(
  salt: string,
  address: string | null,
  userAgent: string | null,
): string {
  return createHmac("sha256", salt)
    .update(`${address ?? ""}|${userAgent ?? ""}`)
    .digest("hex")
    .slice(0, 32);
}

const saltCache = new Map<string, string>();

async function saltFor(day: string, store: StatsStore): Promise<string> {
  const cached = saltCache.get(day);
  if (cached) return cached;
  const salt = await store.readSalt(day);
  // Wenige Tage im Speicher; das Salz eines alten Tages ist wertlos.
  if (saltCache.size > 4) saltCache.clear();
  saltCache.set(day, salt);
  return salt;
}

/**
 * Besucher-Digest in den Puffer legen. Fehler dürfen die Anfrage nicht
 * berühren — der Aufrufer plant das ohnehin nach der Antwort ein.
 */
export async function trackVisitor(
  request: NextRequest,
  route: string,
  store?: StatsStore,
): Promise<void> {
  if (!statsEnabled()) return;
  if (!countsVisitors(route)) return;
  if (visitorOptOut(request)) return;
  const day = dayInRome();
  const target = store ?? createStatsStore();
  const salt = await saltFor(day, target);
  recordVisitor(
    visitorDigest(
      salt,
      clientAddress(request),
      request.headers.get("user-agent"),
    ),
  );
}

/** Nur für Tests: Salz-Zwischenspeicher vergessen. */
export function resetVisitorSalt(): void {
  saltCache.clear();
}
