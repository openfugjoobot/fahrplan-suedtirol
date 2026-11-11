import type { Vehicle } from "@/domain/vehicle";
import { arr, asWire, str, num } from "../wire";

/** Betreiber, dessen Fahrten Züge sind (siehe `Vehicle.train`). */
const TRAIN_OPERATOR = "STA";

/**
 * ISO-8601-Dauer (`PT30S`, `-PT1M40S`, `PT1H2M3S`) in Sekunden.
 *
 * SIRI erlaubt Tage: ein Fahrzeug, das seit gestern unterwegs ist, meldet
 * `P1DT2H`. Ohne die Tage wäre die Verspätung um einen Tag zu klein.
 */
export function isoDurationToSeconds(value: string): number | null {
  const match = /^(-)?P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(
    value.trim(),
  );
  if (!match) return null;
  const [, sign, days, hours, minutes, seconds] = match;
  if (days == null && hours == null && minutes == null && seconds == null) return null;
  const total =
    Number(days ?? 0) * 86_400 +
    Number(hours ?? 0) * 3_600 +
    Number(minutes ?? 0) * 60 +
    Number(seconds ?? 0);
  return sign ? -total : total;
}

/**
 * `ServiceDelivery.VehicleMonitoringDelivery.VehicleActivity[]` → `Vehicle[]`.
 *
 * Was fehlt, fällt weg statt geraten zu werden: ohne Position (0/0 wäre der
 * Golf von Guinea) oder ohne Fahrt-Schlüssel kann die Karte nichts anfangen.
 */
function atStopValue(value: unknown): boolean | null {
  const text = str(value).trim();
  if (text === "true") return true;
  if (text === "false") return false;
  return null;
}

export function mapVehicles(payload: unknown): Vehicle[] {
  const body = asWire(payload);
  const delivery = asWire(asWire(body.ServiceDelivery).VehicleMonitoringDelivery);
  const activity = arr<unknown>(delivery.VehicleActivity);

  const vehicles: Vehicle[] = [];
  for (const raw of activity) {
    const entry = asWire(raw);
    const journey = asWire(entry.MonitoredVehicleJourney);
    const location = asWire(journey.VehicleLocation);
    const call = asWire(journey.MonitoredCall);
    const frame = asWire(journey.FramedVehicleJourneyRef);

    const id = str(frame.DatedVehicleJourneyRef).trim();
    const lat = num(location.Latitude);
    const lon = num(location.Longitude);
    if (!id || lat == null || lon == null) continue;

    const line = str(journey.PublishedLineName).trim() || str(journey.LineRef).trim();
    if (!line) continue;

    const operator = str(journey.OperatorRef).trim();
    const delay = isoDurationToSeconds(str(journey.Delay));

    vehicles.push({
      id,
      line: line.trim(),
      direction: str(journey.DirectionName).trim(),
      operator,
      vehicleRef: str(journey.VehicleRef).trim(),
      lat,
      lon,
      delaySec: delay,
      // Absichtlich unverändert: der Ref ist die EFA-Referenz, so wie sie ist.
      nextStopRef: str(call.StopPointRef),
      // Fehlt die Angabe, ist sie unbekannt — nicht "false".
      atStop: atStopValue(call.VehicleAtStop),
      recordedAt: str(entry.RecordedAtTime).trim(),
      train: operator === TRAIN_OPERATOR,
    });
  }
  return vehicles;
}
