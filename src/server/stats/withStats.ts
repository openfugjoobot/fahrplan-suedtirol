import type { NextRequest } from "next/server";
import { maybeFlush, record, recordSlot, scheduleAfterResponse } from "./recorder";
import { trackVisitor } from "./visitors";

/*
  Jede API-Route wird einmal umschlossen, statt in jedem Handler drei Zeilen
  zu wiederholen:

      export const GET = withStats("departures", handleGet);

  Gezählt wird nach der Antwort (Status ist dann bekannt), der Flush läuft über
  `after()` hinter der Antwort. Die Antwort selbst wird unverändert
  durchgereicht; Fehler werden weitergeworfen.

  Zwei Überladungen, damit die Signatur der Route erhalten bleibt: Routen ohne
  Parameter bekommen eine Funktion mit einem Argument, dynamische Routen
  (`[id]`) eine mit `context` — Next prüft beides beim Build.
*/

type SyncOrAsync = Response | Promise<Response>;
type OptionalContextHandler = (
  request: NextRequest,
  context?: unknown,
) => SyncOrAsync;

/**
 * Routen, die keine Nutzung sind. Der Fahrzeug-Poller läuft im Hintergrund,
 * sagt nichts darüber aus, wie die App benutzt wird, und würde die Zahlen
 * dominieren — er wird deshalb gar nicht erst gezählt.
 */
const NOT_COUNTED = new Set(["vehicles"]);

export function withStats(
  route: string,
  handler: (request: NextRequest) => SyncOrAsync,
): (request: NextRequest) => Promise<Response>;
export function withStats<Context>(
  route: string,
  handler: (request: NextRequest, context: Context) => SyncOrAsync,
): (request: NextRequest, context: Context) => Promise<Response>;
export function withStats(
  route: string,
  handler: OptionalContextHandler,
): (request: NextRequest, context?: unknown) => Promise<Response> {
  return async (request, context) => {
    if (NOT_COUNTED.has(route)) return handler(request, context);

    let status = 500;
    try {
      const response = await handler(request, context);
      status = response.status;
      return response;
    } finally {
      if (status >= 400) {
        record("api_err", `${route}:${status}`);
      } else {
        record("api", route);
      }
      recordSlot();

      scheduleAfterResponse(async () => {
        await trackVisitor(request, route);
        await maybeFlush();
      });
    }
  };
}
