import type { SearchOptions } from "@/domain/searchOptions";

/*
  Suchoptionen als Query-Parameter — das Gegenstueck zu
  `app/api/searchOptionParams.ts`. Verbindungssuche und Fahrpreis muessen
  dieselben Optionen schicken: Die Preissuche holt die Verbindungsliste erneut
  und `index` benennt eine Position darin.

  Gesendet wird nur, was vom Standard abweicht — ein leeres Formular soll
  keine Parameter mitschleppen.
*/
export function appendSearchOptions(params: URLSearchParams, options?: SearchOptions): void {
  if (!options) return;
  if (options.routeType && options.routeType !== "leasttime") params.set("routeType", options.routeType);
  if (options.maxChanges != null) params.set("maxChanges", String(options.maxChanges));
  if (options.walkingSpeed && options.walkingSpeed !== "normal") {
    params.set("walkingSpeed", options.walkingSpeed);
  }
  for (const key of [
    "noStairs",
    "noEscalators",
    "noElevators",
    "lowPlatformOnly",
    "wheelchair",
    "bikeTakeAlong",
    "longDistance",
  ] as const) {
    if (options[key]) params.set(key, "1");
  }
  if (options.modes && options.modes.length > 0) {
    params.set("modes", options.modes.join(","));
  }
}
