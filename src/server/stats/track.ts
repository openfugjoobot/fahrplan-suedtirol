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
*/

export interface ConnectionStatInput {
  locale: Locale;
  from: string;
  to: string;
  via?: string | null;
  arrival: boolean;
  routeType?: string;
  maxChanges?: number;
  walkingSpeed?: string;
  noStairs?: boolean;
  noEscalators?: boolean;
  noElevators?: boolean;
  lowPlatformOnly?: boolean;
  wheelchair?: boolean;
  bikeTakeAlong?: boolean;
  longDistance?: boolean;
  modes: readonly string[];
}

export function trackConnectionSearch(
  input: ConnectionStatInput,
  result: ConnectionsResult | null,
): void {
  record("locale", input.locale);
  record("search", `${input.from}>${input.to}`);
  record("stop", input.from, result?.origin ?? null);
  record("stop", input.to, result?.destination ?? null);

  record("option", `direction=${input.arrival ? "arrival" : "departure"}`);
  record("option", `routeType=${input.routeType ?? "standard"}`);
  record("option", `maxChanges=${input.maxChanges ?? "standard"}`);
  record("option", `walkingSpeed=${input.walkingSpeed ?? "standard"}`);
  record("option", `modes=${sortModes(input.modes)}`);

  if (input.via) record("option", "via=1");
  if (input.noStairs) record("option", "barriere=no-stairs");
  if (input.noEscalators) record("option", "barriere=no-escalators");
  if (input.noElevators) record("option", "barriere=no-elevators");
  if (input.lowPlatformOnly) record("option", "barriere=low-platform");
  if (input.wheelchair) record("option", "barriere=wheelchair");
  if (input.bikeTakeAlong) record("option", "mitnahme=bike");
  if (input.longDistance) record("option", "fernverkehr=1");
}

export interface DepartureStatInput {
  locale: Locale;
  stop?: string;
  coord?: string;
  arrivals: boolean;
  modes: readonly string[];
}

export function trackDepartureSearch(
  input: DepartureStatInput,
  result: DeparturesResult | null,
): void {
  record("locale", input.locale);
  if (input.stop) {
    const name = result?.stop ?? result?.departures[0]?.stopName ?? null;
    record("stop", input.stop, name);
  } else {
    record("option", "coord=1");
  }
  record("option", `direction=${input.arrivals ? "arrival" : "departure"}`);
  record("option", `modes=${sortModes(input.modes)}`);
}

/**
 * Die Haltestellensuche selbst zählt nur als Anfrage (`api|stops`). Der
 * Suchtext bleibt im Gerät.
 */
export function trackStopSearch(): void {
  record("option", "haltestellensuche=1");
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

function sortModes(modes: readonly string[]): string {
  const sorted = [...new Set(modes)].sort();
  return sorted.length > 0 ? sorted.join(",") : "alle";
}
