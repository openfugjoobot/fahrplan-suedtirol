import { shortDayLabel, weekdayFromShort } from "./time";
import {
  LOCALE_LABELS,
  MARKER_GROUPS,
  MODE_LABELS,
  OPTION_GROUP_LABELS,
  OPTION_VALUE_LABELS,
  ROUTE_LABELS,
} from "./routes";
import { emptyDay, parseCounterId, type DayDoc } from "./types";

/*
  Reine Auswertung: aus Tagesdokumenten wird der Bericht. Kein Redis, keine
  Uhr, kein React — damit ist die Rechnung testbar, ohne einen Store zu
  bauen. Die Seite entscheidet nur, welche Tage sie liest.
*/

export interface LiveNumbers {
  companions: number | null;
  pushSubscriptions: number | null;
  devices: number | null;
}

export interface CountRow {
  key: string;
  label: string;
  count: number;
}

export interface RouteRow extends CountRow {
  errors: number;
}

export interface ReportDay {
  day: string;
  label: string;
  visitors: number;
  api: number;
  errors: number;
  searches: number;
  departures: number;
  companions: number;
}

export interface ReportOptionGroup {
  group: string;
  label: string;
  values: CountRow[];
}

export interface ReportSlot {
  weekday: number;
  hour: number;
  count: number;
}

export interface Report {
  generatedAt: string;
  days: ReportDay[];
  totals: {
    visitors: number;
    api: number;
    errors: number;
    searches: number;
    departures: number;
    stops: number;
    companionsStarted: number;
    companionsFinished: number;
    companionsCancelled: number;
    pushSubscribed: number;
    pushUnsubscribed: number;
    devicesRegistered: number;
  };
  routes: RouteRow[];
  stops: CountRow[];
  pairs: CountRow[];
  options: ReportOptionGroup[];
  locales: CountRow[];
  slots: ReportSlot[];
  live: LiveNumbers;
}

export interface ReportInput {
  days: readonly string[];
  docs: readonly DayDoc[];
  visitors: readonly number[];
  /** `stop|123` → EFA-Name. */
  labels: Readonly<Record<string, string>>;
  live?: LiveNumbers;
  generatedAt?: string;
}

function bump(map: Map<string, number>, key: string, count: number): void {
  map.set(key, (map.get(key) ?? 0) + count);
}

function rows(
  map: Map<string, number>,
  limit: number,
  label: (key: string) => string,
): CountRow[] {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"))
    .slice(0, limit)
    .map(([key, count]) => ({ key, label: label(key), count }));
}

function errorRoute(key: string): string {
  const separator = key.lastIndexOf(":");
  return separator > 0 ? key.slice(0, separator) : key;
}

function bumpOption(
  options: Map<string, Map<string, number>>,
  key: string,
  count: number,
): void {
  const separator = key.indexOf("=");
  if (separator <= 0) return;
  const group = key.slice(0, separator);
  const value = key.slice(separator + 1) || "1";
  const values = options.get(group) ?? new Map<string, number>();
  values.set(value, (values.get(value) ?? 0) + count);
  options.set(group, values);
}

function optionLabel(group: string, value: string): string {
  if (group === "modes") {
    if (value === "alle") return OPTION_VALUE_LABELS.alle ?? "Alle";
    return value
      .split(",")
      .map((mode) => MODE_LABELS[mode] ?? mode)
      .join(" + ");
  }
  if (value === "1" && MARKER_GROUPS.has(group)) return "Ja";
  return OPTION_VALUE_LABELS[value] ?? value;
}

export function buildReport(input: ReportInput): Report {
  const routes = new Map<string, number>();
  const errors = new Map<string, number>();
  const stops = new Map<string, number>();
  const pairs = new Map<string, number>();
  const options = new Map<string, Map<string, number>>();
  const locales = new Map<string, number>();
  const companions = new Map<string, number>();
  const slots = new Map<string, number>();
  const days: ReportDay[] = [];

  input.days.forEach((day, index) => {
    const doc = input.docs[index] ?? emptyDay();
    const point: ReportDay = {
      day,
      label: shortDayLabel(day),
      visitors: input.visitors[index] ?? 0,
      api: 0,
      errors: 0,
      searches: 0,
      departures: 0,
      companions: 0,
    };

    for (const [id, count] of Object.entries(doc.c)) {
      if (!Number.isFinite(count) || count <= 0) continue;
      const parsed = parseCounterId(id);
      if (!parsed) continue;
      const { kind, key } = parsed;
      switch (kind) {
        case "api":
          bump(routes, key, count);
          point.api += count;
          if (key === "departures") point.departures += count;
          break;
        case "api_err":
          bump(errors, errorRoute(key), count);
          point.errors += count;
          break;
        case "search":
          bump(pairs, key, count);
          point.searches += count;
          break;
        case "stop":
          bump(stops, key, count);
          break;
        case "option":
          bumpOption(options, key, count);
          break;
        case "locale":
          bump(locales, key, count);
          break;
        case "companion":
          bump(companions, key, count);
          if (key === "start") point.companions += count;
          break;
        case "push":
        case "device":
          break;
      }
    }

    for (const [slot, count] of Object.entries(doc.s)) {
      if (Number.isFinite(count) && count > 0) bump(slots, slot, count);
    }

    days.push(point);
  });

  const stopName = (id: string): string => input.labels[`stop|${id}`] ?? id;
  const totals = {
    visitors: days.reduce((sum, day) => sum + day.visitors, 0),
    api: days.reduce((sum, day) => sum + day.api, 0),
    errors: days.reduce((sum, day) => sum + day.errors, 0),
    searches: days.reduce((sum, day) => sum + day.searches, 0),
    departures: days.reduce((sum, day) => sum + day.departures, 0),
    stops: [...stops.values()].reduce((sum, count) => sum + count, 0),
    companionsStarted: companions.get("start") ?? 0,
    companionsFinished: companions.get("finish") ?? 0,
    companionsCancelled: companions.get("cancel") ?? 0,
    pushSubscribed: 0,
    pushUnsubscribed: 0,
    devicesRegistered: 0,
  };

  // Push und Geräte stehen in eigenen Arten; dort zählen sie nicht pro Tag.
  for (const [, doc] of input.docs.entries()) {
    for (const [id, count] of Object.entries(doc.c)) {
      const parsed = parseCounterId(id);
      if (!parsed || !Number.isFinite(count) || count <= 0) continue;
      if (parsed.kind === "push" && parsed.key === "subscribe") totals.pushSubscribed += count;
      if (parsed.kind === "push" && parsed.key === "unsubscribe") totals.pushUnsubscribed += count;
      if (parsed.kind === "device" && parsed.key === "register") totals.devicesRegistered += count;
    }
  }

  const routesWithErrors = new Set([...routes.keys(), ...errors.keys()]);
  const routeRows: RouteRow[] = [...routesWithErrors]
    .map((route) => ({
      key: route,
      label: ROUTE_LABELS[route] ?? route,
      count: routes.get(route) ?? 0,
      errors: errors.get(route) ?? 0,
    }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "de"));

  const optionGroups: ReportOptionGroup[] = [...options.entries()]
    .map(([group, values]) => ({
      group,
      label: OPTION_GROUP_LABELS[group] ?? group,
      values: rows(values, 8, (value) => optionLabel(group, value)),
    }))
    .sort((a, b) => {
      const order = Object.keys(OPTION_GROUP_LABELS);
      const left = order.indexOf(a.group);
      const right = order.indexOf(b.group);
      return (left < 0 ? 99 : left) - (right < 0 ? 99 : right);
    });

  return {
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    days,
    totals,
    routes: routeRows,
    stops: rows(stops, 20, stopName),
    pairs: rows(pairs, 15, (key) => {
      const separator = key.indexOf(">");
      if (separator < 0) return key;
      const from = key.slice(0, separator);
      const to = key.slice(separator + 1);
      return `${stopName(from)} → ${stopName(to)}`;
    }),
    options: optionGroups,
    locales: rows(locales, 5, (key) => LOCALE_LABELS[key] ?? key),
    slots: [...slots.entries()]
      .map(([key, count]) => {
        const match = /^([A-Za-z]{2})-(\d{2})$/.exec(key);
        return {
          weekday: match ? weekdayFromShort(match[1] ?? "Mo") : 0,
          hour: match ? Number(match[2]) : 0,
          count,
        };
      })
      .filter((slot) => Number.isInteger(slot.hour) && slot.hour >= 0 && slot.hour <= 23)
      .sort((a, b) => a.weekday - b.weekday || a.hour - b.hour),
    live: input.live ?? { companions: null, pushSubscriptions: null, devices: null },
  };
}
