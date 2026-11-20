/**
 * Suchoptionen für die Verbindungssuche.
 *
 * Liegt in `domain/`, weil es von UI (FilterSheet, SearchSheet), Hooks
 * (useConnections), Storage (lib/storage) und EFA (endpoints/tripRequest)
 * gleichermassen gebraucht wird.
 */

export interface SearchOptions {
  routeType?: "leasttime" | "leastinterchange" | "leastwalking" | "direct";
  maxChanges?: number | null;
  walkingSpeed?: "normal" | "slow" | "fast";
  noStairs?: boolean;
  noEscalators?: boolean;
  noElevators?: boolean;
  lowPlatformOnly?: boolean;
  wheelchair?: boolean;
  bikeTakeAlong?: boolean;
  longDistance?: boolean;
  modes?: Array<"train" | "bus" | "cable">;
}
