import { createHash } from "node:crypto";
import type { Locale } from "@/i18n/config";
import type { ConnectionsResult } from "@/domain/connection";
import type { DeparturesResult } from "@/domain/departure";
import { record } from "./recorder";

/*
  Fachliche Zähler. Die Route Handler rufen genau eine dieser Funktionen auf,
  nachdem der Use-Case geantwortet hat — die Zuordnung von Anfrage zu Zähler
  steht damit an einer Stelle und nicht verteilt in den Routen.

  Bewusst NICHT gespeichert wird der Suchtext der Haltestellensuche: darin
  können Adressen oder Namen stehen. „Häufigste Haltestellen“ ergibt sich aus
  den aufgelösten IDs samt EFA-Namen, das ist ohnehin genauer als der Tipptext.
  Auch die Suchfilter (Umstiege, Gehtempo, Barrieren, Verkehrsmittel) werden
  nicht erhoben: sie sagen wenig über die Nutzung und kosten nur Daten.

  Die Landing Page benutzt dieselben API-Routen wie die Auskunft. Ihre Aufrufe
  tragen `source=landing`; Haltestellen und Paare bekommen dann das Präfix
  `landing:`, damit sie nicht in der App-Rangliste landen (ADR 0011). Die
  Landing-Aufrufe zählen als `source|landing` einmal je Anfrage.
*/

export type StatsSource = "app" | "landing";

const LANDING_PREFIX = "landing:";

export function isLandingSource(value: string | null | undefined): boolean {
  return value === "landing";
}

/** Query-Wert `source` → Quelle der Anfrage. Alles außer `landing` ist App. */
export function statsSource(value: string | null | undefined): StatsSource {
  return isLandingSource(value) ? "landing" : "app";
}

/**
 * Zählerschlüssel für eine Haltestelle oder Straße.
 *
 * EFA-Straßen-IDs sind lang und enthalten Leerzeichen (`streetID:…: 39100:…`);
 * der Store erlaubt nur kurze Schlüssel. Dann steht ein stabiler Hash im
 * Schlüssel, der Name im Label — dieselbe Information, nur ohne Freitext.
 */
export function stopCounterKey(id: string): string {
  if (/^[A-Za-z0-9_.:+,>=[\]/-]{1,80}$/.test(id)) return id;
  return `h:${createHash("sha256").update(id).digest("hex").slice(0, 20)}`;
}

function scoped(key: string, landing: boolean): string {
  return landing ? `${LANDING_PREFIX}${key}` : key;
}

function markSource(landing: boolean, route?: string): void {
  if (!landing) return;
  record("source", "landing");
  if (route) record("source", route);
}

export interface ConnectionStatInput {
  locale: Locale;
  from: string;
  to: string;
  source?: StatsSource;
}

export function trackConnectionSearch(
  input: ConnectionStatInput,
  result: ConnectionsResult | null,
): void {
  const landing = input.source === "landing";
  markSource(landing, "landing-connections");
  if (!landing) record("locale", input.locale);

  const fromKey = stopCounterKey(input.from);
  const toKey = stopCounterKey(input.to);
  record("stop", scoped(fromKey, landing), result?.origin ?? null);
  record("stop", scoped(toKey, landing), result?.destination ?? null);
  record("search", scoped(`${fromKey}>${toKey}`, landing));
}

export interface DepartureStatInput {
  locale: Locale;
  stop?: string;
  source?: StatsSource;
}

export function trackDepartureSearch(
  input: DepartureStatInput,
  result: DeparturesResult | null,
): void {
  const landing = input.source === "landing";
  markSource(landing, "landing-departures");
  if (!landing) record("locale", input.locale);

  if (input.stop) {
    const name = result?.stop ?? result?.departures[0]?.stopName ?? null;
    record("stop", scoped(stopCounterKey(input.stop), landing), name);
  }
}

/**
 * Die Haltestellensuche selbst zählt über `api|stops`. Hier wird nur vermerkt,
 * wenn sie von der Landing Page kam.
 */
export function trackStopSearch(source?: StatsSource): void {
  if (source === "landing") markSource(true, "landing-stops");
}

export type CompanionEvent = "start" | "update" | "stop" | "finish" | "cancel";

export function trackCompanion(event: CompanionEvent): void {
  record("companion", event);
}

export function trackPush(event: "subscribe" | "unsubscribe" | "dispatch"): void {
  record("push", event);
}

export function trackDevice(event: "register" | "update" | "delete"): void {
  record("device", event);
}
