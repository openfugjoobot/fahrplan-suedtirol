/*
  Echte Daten für das Sheet.

  Alles kommt aus den echten EFA-Antworten und läuft durch den echten Mapper:
  Wenn ein Mapper bricht, bricht der Sheet-Build — das ist gewollt.
*/
import tripOk from "../../../src/efa/__fixtures__/trip.ok.json";
import dmOk from "../../../src/efa/__fixtures__/dm.ok.json";
import tripVinschgau from "../../../src/efa/__fixtures__/trip.vinschgau.json";
import dmCancelled from "../../../src/efa/__fixtures__/dm.cancelled.json";
import { mapConnections } from "../../../src/efa/mappers/trip";
import { mapDepartures } from "../../../src/efa/mappers/dm";
import { forDisplay } from "../../../src/domain/connection";

/*
  Die Anzeigeform der Suchantwort: `forDisplay` entfernt `raw` und `itdFare`,
  genau wie die API es tut. Ohne diesen Schritt stünde im Sheet mehr, als der
  Browser je sieht. Orte und Session setzt der Route Handler aus der
  EFA-Antwort; für die Darstellung braucht das Sheet nur die Liste.
*/
export const REAL_CONNECTIONS = forDisplay({
  origin: null,
  destination: null,
  connections: mapConnections(tripOk),
  warnings: [],
  session: null,
}).connections;

/*
  Abfahrtsmonitor Bozen am 18.10.2026. Der Tagesfilter ist wichtig: EFA hängt
  an dieselbe Antwort den Folgetag, sonst sähe „05:35“ von morgen wie eine
  Abfahrt in wenigen Minuten aus.
*/
export const REAL_DEPARTURES = mapDepartures(dmOk, "20261018").slice(0, 25);

/** Vinschgaubahn, gemappt aus der echten EFA-Antwort. */
export const VINSCHGAU = mapConnections(tripVinschgau);

/** Ausfälle, gemappt aus der echten EFA-Antwort. */
export const CANCELLED_DEPARTURES = mapDepartures(dmCancelled);

/** Erste Verbindung mit Echtzeit, erste ohne — für den Vergleich. */
export const KNOWN_REALTIME = REAL_DEPARTURES.find(
  (departure) => departure.punctuality.kind === "known",
);
export const UNKNOWN_REALTIME = REAL_DEPARTURES.find(
  (departure) => departure.punctuality.kind === "unknown",
);
