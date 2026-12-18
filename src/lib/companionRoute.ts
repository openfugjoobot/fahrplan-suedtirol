import type { Connection, Leg, StopPoint, TripStop } from "@/domain/connection";
import type { CompanionLeg, CompanionPlan, CompanionStopRef } from "@/domain/companion";
import { stopIndexOf } from "@/domain/companion";

interface StopLike {
  id?: string;
  name: string;
  platform: string | null;
  planned: string | null;
  delayMin: number | null;
  coords?: string;
}

function addMinutes(clock: string | null, minutes: number | null): string | null {
  if (!clock || minutes == null) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
  if (!match) return null;
  const total = (Number(match[1]) * 60 + Number(match[2]) + minutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function coordsOf(value: string | undefined | null): { lat: number; lon: number } | null {
  if (!value) return null;
  const [lon, lat] = value.split(",").map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

function meters(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLon = (b.lon - a.lon) * toRad;
  const lat = (a.lat + b.lat) / 2;
  const x = dLon * Math.cos(lat * toRad);
  return Math.hypot(dLat, x) * 6_371_000;
}

function parsePath(path: string | undefined | null): Array<[number, number]> {
  if (!path) return [];
  const out: Array<[number, number]> = [];
  for (const pair of path.trim().split(/\s+/)) {
    const [lonRaw, latRaw] = pair.split(",");
    const lon = Number(lonRaw);
    const lat = Number(latRaw);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    if (Math.abs(lon) > 180 || Math.abs(lat) > 90) continue;
    out.push([lon, lat]);
  }
  return out;
}

/**
 * Fahrspur der aktiven Etappe auf den Abschnitt zwischen Ein- und Ausstieg
 * kuerzen. `run.path` beschreibt die GANZE Fahrt (oft weit vor dem Einstieg);
 * auf der Karte soll aber die begleitete Verbindung stehen, nicht die
 * komplette Linie.
 */
function legPath(
  runPath: string | null | undefined,
  stops: StopLike[],
): string | undefined {
  const points = parsePath(runPath);
  if (points.length < 2) return undefined;

  const from = coordsOf(stops[0]?.coords);
  const to = coordsOf(stops[stops.length - 1]?.coords);
  if (!from || !to) return undefined;

  const nearest = (target: { lat: number; lon: number }) => {
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    points.forEach(([lon, lat], index) => {
      const distance = meters(target, { lat, lon });
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  };

  const a = nearest(from);
  const b = nearest(to);
  const [start, end] = a <= b ? [a, b] : [b, a];
  // `slice` schliesst das Ende aus — der Ausstiegspunkt muss mit hinein.
  const slice = points.slice(start, Math.max(end, start + 1) + 1);
  if (slice.length < 2) return undefined;
  return slice.map(([lon, lat]) => `${lon},${lat}`).join(" ");
}

function pathFromStops(stops: StopLike[]): string | undefined {
  const coords = stops
    .map((stop) => coordsOf(stop.coords))
    .filter((value): value is { lat: number; lon: number } => value !== null);
  if (coords.length < 2) return undefined;
  return coords.map((point) => `${point.lon},${point.lat}`).join(" ");
}

function planStop(stop: CompanionStopRef): StopLike {
  return {
    id: stop.id,
    name: stop.name,
    platform: stop.platform ?? null,
    planned: stop.planned ?? null,
    delayMin: null,
    coords: stop.coords,
  };
}

function liveStop(stop: TripStop): StopLike {
  return {
    id: stop.id,
    name: stop.name,
    platform: stop.platform ?? null,
    planned: stop.time,
    delayMin: stop.delayMin,
    coords: stop.coords,
  };
}

function stopPoint(stop: StopLike, date: string | null): StopPoint {
  return {
    id: stop.id,
    name: stop.name,
    platform: stop.platform,
    planned: stop.planned,
    realtime: addMinutes(stop.planned, stop.delayMin),
    date,
    punctuality:
      stop.delayMin == null ? { kind: "unknown" } : { kind: "known", delayMin: stop.delayMin },
    coords: stop.coords,
    cancelled: false,
  };
}

function legStops(
  leg: CompanionLeg,
  liveRun: { run: { stops: TripStop[]; path: string | null }; cancelled: boolean } | null,
): { stops: StopLike[]; path?: string; cancelled: boolean } {
  if (liveRun && liveRun.run.stops.length > 0) {
    const from = stopIndexOf(liveRun.run.stops, leg.from);
    const to = stopIndexOf(liveRun.run.stops, leg.to, Math.max(0, from));
    if (from >= 0) {
      const slice = liveRun.run.stops.slice(from, to >= 0 ? to + 1 : undefined);
      if (slice.length > 0) {
        const stops = slice.map(liveStop);
        return {
          stops,
          path: legPath(liveRun.run.path, stops) ?? leg.path ?? pathFromStops(stops),
          cancelled: liveRun.cancelled,
        };
      }
    }
  }
  const stops = leg.stops?.length ? leg.stops.map(planStop) : [planStop(leg.from), planStop(leg.to)];
  return { stops, path: leg.path ?? pathFromStops(stops), cancelled: false };
}

/**
 * Der ganze begleitete Weg als `Connection` fuer die Karte.
 *
 * Alle Etappen, damit die Karte den kompletten Verlauf zeichnet — nicht nur
 * die Etappe, in der man gerade sitzt. Die aktive Etappe nutzt die echte
 * Fahrspur aus dem Live-Verlauf (auf Ein-/Ausstieg gekuerzt), die uebrigen
 * eine Linie durch ihre Halte.
 */
export function connectionFromPlan(
  plan: CompanionPlan,
  live: { legIndex: number; run: { stops: TripStop[]; path: string | null }; platform: string | null; cancelled: boolean } | null,
): Connection | null {
  if (plan.legs.length === 0) return null;

  const legs: Leg[] = plan.legs.map((leg) => {
    const liveRun = live && live.legIndex === leg.index ? live : null;
    const { stops, path, cancelled } = legStops(leg, liveRun);
    const departure = stopPoint(stops[0], leg.date ?? null);
    if (cancelled) departure.cancelled = true;
    const arrival = stopPoint(stops[stops.length - 1], leg.date ?? null);
    const intermediateStops: TripStop[] = stops.slice(1, -1).map((stop) => ({
      id: stop.id,
      name: stop.name,
      time: stop.planned,
      delayMin: stop.delayMin,
      platform: stop.platform,
      coords: stop.coords,
    }));
    return {
      line: leg.line,
      product: leg.product,
      destination: leg.direction,
      mot: leg.mot,
      /*
        Gattung mitgeben: sonst kennt die Karte nur `mot` und zeichnet jeden
        Fussweg als Buslinie — durchgezogen und blau statt punktiert und grau
        (gemeldet 18.12.).
      */
      modeType: leg.modeType,
      code: leg.code,
      symbol: leg.symbol,
      tripKey: leg.tripKey,
      lineStateless: leg.lineStateless,
      durationMin: 0,
      departure,
      arrival,
      intermediateStops,
      path,
    };
  });

  const first = plan.legs[0];
  const last = plan.legs[plan.legs.length - 1];
  return {
    depart: first.from.planned ?? null,
    arrive: last.to.planned ?? null,
    duration: "",
    interchange: plan.legs.length - 1,
    legs,
  };
}
