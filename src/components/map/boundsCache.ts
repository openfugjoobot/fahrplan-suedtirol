import type { MapStop } from "./toMapStops";
import type { Locale } from "@/i18n/config";
import type { Bounds } from "./useMapStops";

/**
 * Zwischenspeicher fuer Haltestellen je Kartenausschnitt.
 *
 * Warum im Client und nicht im Server: `/api/map-pins` bekommt bei jedem
 * Verschieben einen neuen Mittelpunkt und Radius, also einen neuen
 * Cache-Schluessel. Der Server-Cache (CDN oder SQLite) hilft dort nie —
 * jede Pan-Bewegung ist ein Fehltreffer. Das Zurueckwischen auf einen schon
 * gesehenen Ausschnitt ist dagegen genau der Fall, den der Client billig
 * beantworten kann, ohne EFA zu fragen.
 *
 * Schluessel sind die gerundeten Grenzen (vier Nachkommastellen) plus Sprache:
 * ein Nick von wenigen Metern soll denselben Eintrag treffen, ein Sprachwechsel
 * aber nicht die deutschen Namen unter italienischer Beschriftung liefern.
 */

/** Rundung: vier Nachkommastellen sind rund 11 m — feiner als ein Finger. */
const KEY_DECIMALS = 4;

export function boundsKey(bounds: Bounds, locale: Locale = "de"): string {
  const round = (value: number) => value.toFixed(KEY_DECIMALS);
  return [
    round(bounds.minLat),
    round(bounds.minLon),
    round(bounds.maxLat),
    round(bounds.maxLon),
    locale,
  ].join(",");
}

/**
 * Kleiner LRU mit Ablaufzeit.
 *
 * `limit` bewusst klein: jeder Eintrag haelt alle Haltestellen des
 * Ausschnitts (bei Bozen rund 440). Drei Ausschnitte sind der Normalfall
 * „hin, zurueck, nochmal hin"; mehr braucht der Daumen nicht.
 */
export class BoundsCache {
  private entries = new Map<string, { stops: MapStop[]; at: number }>();

  constructor(
    private readonly limit = 3,
    /** Ablaufzeit in Millisekunden; 0 laesst sofort verfallen (fuer Tests). */
    private readonly ttlMs = 5 * 60_000,
    private readonly now: () => number = () => Date.now(),
  ) {}

  get(key: string): MapStop[] | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    // `>=`: eine TTL von 0 heißt „sofort verfallen", nicht „unbegrenzt".
    if (this.now() - entry.at >= this.ttlMs) {
      this.entries.delete(key);
      return null;
    }
    // Wieder jung: hinten anstellen, damit der aelteste zuerst faellt.
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.stops;
  }

  set(key: string, stops: MapStop[]): void {
    this.entries.delete(key);
    this.entries.set(key, { stops, at: this.now() });
    while (this.entries.size > this.limit) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }
}
