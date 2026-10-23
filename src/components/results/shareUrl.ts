import type { Connection } from "@/domain/connection";
import type { Stop } from "@/domain/stop";

export interface ShareLinkInput {
  base: string;
  from: Stop | null;
  to: Stop | null;
  date: string;
  time: string;
  arrival: boolean;
  connection?: Connection;
  /** Vollständige Such-Optionen (Filter, Verkehrsmittel), damit der Link exakt reproduzierbar ist. */
  options?: import("@/efa/endpoints/tripRequest").SearchOptions;
}

/**
 * Deep-Link einer Verbindung. Der Empfänger öffnet die App mit derselben
 * Suche — die Parameter liest die App beim Start bereits aus.
 * `connection` bleibt in der Signatur, damit der Aufrufer nicht zwei
 * verschiedene Objekte herumreichen muss.
 */
export function shareUrl({ base, from, to, date, time, arrival, options }: ShareLinkInput): string {
  const url = new URL(base);
  if (from?.id) url.searchParams.set("from", from.id);
  if (to?.id) url.searchParams.set("to", to.id);
  /*
    Name, Ort und Koordinate mitgeben: die Empfänger-App baut die Suche daraus
    auf. Es gibt keinen Endpunkt, der eine Haltestelle allein über ihre ID
    liefert — mit IDs allein öffnete der Link nur die Startseite.
  */
  if (from?.name) url.searchParams.set("fromName", from.name);
  if (from?.place) url.searchParams.set("fromPlace", from.place);
  if (from?.coords) url.searchParams.set("fromCoord", from.coords);
  if (to?.name) url.searchParams.set("toName", to.name);
  if (to?.place) url.searchParams.set("toPlace", to.place);
  if (to?.coords) url.searchParams.set("toCoord", to.coords);
  if (date) url.searchParams.set("date", date);
  if (time) url.searchParams.set("time", time);
  if (arrival) url.searchParams.set("arr", "1");

  // Nur Nicht-Standard-Filter in den Link — Defaults werden weggelassen
  if (options) {
    if (options.routeType && options.routeType !== "leasttime") url.searchParams.set("routeType", options.routeType);
    if (options.maxChanges != null) url.searchParams.set("maxChanges", String(options.maxChanges));
    if (options.walkingSpeed && options.walkingSpeed !== "normal") url.searchParams.set("walkingSpeed", options.walkingSpeed);
    for (const key of ["noStairs", "noEscalators", "noElevators", "lowPlatformOnly", "wheelchair", "bikeTakeAlong", "longDistance"] as const) {
      if (options[key]) url.searchParams.set(key, "1");
    }
    // modes: nur mitschicken, wenn nicht alle drei aktiv (Default = alle)
    if (options.modes && options.modes.length > 0 && options.modes.length < 3) {
      url.searchParams.set("modes", options.modes.join(","));
    }
  }
  return url.toString();
}

/**
 * Deep-Link zu den Abfahrten einer Haltestelle. Die Haltestelle kommt
 * vollständig mit (ID, Name, Ort, Koordinate): es gibt keinen Endpunkt, der
 * eine Haltestelle allein über ihre ID auflöst, deshalb baut die Empfänger-App
 * sie direkt aus dem Link auf.
 */
export function departuresShareUrl({
  base,
  stop,
}: {
  base: string;
  stop: { id: string; name: string; place?: string; coords?: string } | null;
}): string {
  const url = new URL(base);
  if (!stop?.id) return url.toString();
  url.searchParams.set("stop", stop.id);
  if (stop.name) url.searchParams.set("name", stop.name);
  if (stop.place) url.searchParams.set("place", stop.place);
  if (stop.coords) url.searchParams.set("coord", stop.coords);
  return url.toString();
}
