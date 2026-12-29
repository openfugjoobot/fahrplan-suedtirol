/*
  Echte Daten für das Sheet.

  Die Fixtures sind die API-Antwort der App, nicht nachgebaute Anzeigedaten.
  Zwei Beispiele laufen zusätzlich durch den echten Mapper: Wenn ein Mapper
  bricht, bricht der Sheet-Build — das ist gewollt.
*/
import connectionsRaw from "../../../contracts/fixtures/connections.ok.json";
import departuresRaw from "../../../contracts/fixtures/departures.ok.json";
import tripVinschgau from "../../../src/efa/__fixtures__/trip.vinschgau.json";
import dmCancelled from "../../../src/efa/__fixtures__/dm.cancelled.json";
import { mapConnections } from "../../../src/efa/mappers/trip";
import { mapDepartures } from "../../../src/efa/mappers/dm";
import type { Connection } from "../../../src/domain/connection";
import type { Departure } from "../../../src/domain/departure";

export const REAL_CONNECTIONS = (connectionsRaw as { connections: Connection[] }).connections;

export const REAL_DEPARTURES = (departuresRaw as { departures: Departure[] }).departures;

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
