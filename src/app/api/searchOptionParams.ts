import { z } from "zod";

/*
  Suchoptionen als Query-Parameter — fuer `/api/connections` und `/api/fares`.

  Beide Routen beschreiben dieselbe Suche: Die Preissuche holt die Verbindung
  erneut, und ohne dieselben Optionen traefe sie eine andere Fahrt als die
  angezeigte. Deshalb liegt die Parameterliste an einer Stelle.

  Die Routen schneiden die Optionen ab und reichen sie als `SearchOptions`
  weiter; `modes` bleibt bis dahin der rohe Komma-String und wird erst mit
  `parseModes` uebersetzt.
*/

/** Query-Booleans: "1"/"true" sind wahr, "0"/"false" und fehlend sind falsch. */
export const queryBoolean = z.preprocess(
  (value) => (value === undefined ? undefined : value === "1" || value === "true"),
  z.boolean().optional(),
);

export const SearchOptionParams = z.object({
  routeType: z.enum(["leasttime", "leastinterchange", "leastwalking", "direct"]).optional(),
  maxChanges: z.coerce.number().int().min(0).max(9).optional(),
  walkingSpeed: z.enum(["normal", "slow", "fast"]).optional(),
  noStairs: queryBoolean,
  noEscalators: queryBoolean,
  noElevators: queryBoolean,
  lowPlatformOnly: queryBoolean,
  wheelchair: queryBoolean,
  bikeTakeAlong: queryBoolean,
  longDistance: queryBoolean,
  modes: z.string().optional(),
});

/** Rohe Optionen aus der URL — `modes` noch als String. */
export type SearchOptionQuery = z.infer<typeof SearchOptionParams>;
