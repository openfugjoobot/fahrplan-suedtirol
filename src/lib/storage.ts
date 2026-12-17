import type { Stop } from "@/domain/stop";
import type { TransportMode } from "@/domain/transportModes";
import type { SearchOptions } from "@/domain/searchOptions";
import { withStoredName } from "./stopLabel";

/**
 * Keys sind unveraendert aus dem Prototyp (`sta-mbk:*`), damit bestehende
 * Favoriten und Verlaeufe weiterlaufen. Filter und Verkehrsmittel folgen
 * derselben Benennung.
 */
const FAVORITES_KEY = "sta-mbk:favorites";
const HISTORY_KEY = "sta-mbk:history";
/** Filter der Suchmaske: Verbindungsart, Umstiege, Barrierefreiheit, Fernverkehr. */
const FILTERS_KEY = "sta-mbk:filters";
/** Verkehrsmittel der Hauptmaske (Zug/Bus/Seilbahn). */
const MODES_KEY = "sta-mbk:modes";
/**
 * Zuletzt gesuchte Haltestellen (eigener Schluessel, nicht der Verbindungs-
 * verlauf). Reihenfolge: neueste zuerst, hoechstens `STOP_HISTORY_MAX`.
 */
const STOP_HISTORY_KEY = "sta-mbk:stops";
const STOP_HISTORY_MAX = 8;

export interface RecentSearch {
  from: Stop;
  to: Stop;
  at: number;
}

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode or quota — favourites are a convenience, not state
  }
}

export const storage = {
  favorites: (): Stop[] => read<Stop[]>(FAVORITES_KEY, []),
  toggleFavorite(stop: Stop): Stop[] {
    const list = read<Stop[]>(FAVORITES_KEY, []);
    // Gespeichert wird der vollständige Name mit Ort („Bozen, Busbahnhof“).
    const stored = withStoredName(stop);
    const next = list.some((s) => s.id === stop.id)
      ? list.filter((s) => s.id !== stop.id)
      : [stored, ...list].slice(0, 12);
    write(FAVORITES_KEY, next);
    return next;
  },
  history: (): RecentSearch[] => read<RecentSearch[]>(HISTORY_KEY, []),
  /** Zuletzt gesuchte Haltestellen, neueste zuerst. */
  recentStops: (): Stop[] => read<Stop[]>(STOP_HISTORY_KEY, []),
  /**
   * Eine Haltestelle als „zuletzt gesucht" vormerken. Nur Haltestellen und der
   * eigene Standort, keine Adressen: die Liste im leeren Feld soll Orte zeigen,
   * keine Hausnummern.
   */
  pushRecentStop(stop: Stop): Stop[] {
    const kind = stop.kind ?? "stop";
    if (kind !== "stop" && kind !== "location") return read<Stop[]>(STOP_HISTORY_KEY, []);
    const list = read<Stop[]>(STOP_HISTORY_KEY, []).filter((entry) => entry.id !== stop.id);
    /*
      Name OHNE Orts-Praefix speichern: die Zeile im Vorschlagsfeld zeigt
      darunter bereits den Ort, mit Praefix staende er zweimal da
      („Meran, Bahnhof Meran / Meran", gemessen 31.10.).
    */
    const gespeichert = { ...stop, name: stop.name, fullName: undefined };
    const next = [gespeichert, ...list].slice(0, STOP_HISTORY_MAX);
    write(STOP_HISTORY_KEY, next);
    return next;
  },
  removeHistory(fromId: string, toId: string): RecentSearch[] {
    const next = read<RecentSearch[]>(HISTORY_KEY, []).filter(
      (h) => !(h.from.id === fromId && h.to.id === toId),
    );
    write(HISTORY_KEY, next);
    return next;
  },
  /**
   * Filter der Suchmaske. `null`, wenn noch nie etwas eingestellt wurde — dann
   * gelten die Standardwerte der Fläche.
   *
   * Ohne die Barrierefreiheit-Häkchen (17.12. entfernt): sie standen in alten
   * Speicherständen weiter auf „an", ohne dass es dafür noch eine Anzeige gab
   * — eine Suche mit unsichtbarem Filter. Sie werden beim Lesen verworfen.
   */
  filters: (): SearchOptions | null => {
    const gespeichert = read<SearchOptions | null>(FILTERS_KEY, null);
    if (!gespeichert) return null;
    const rest: SearchOptions = { ...gespeichert };
    delete rest.noStairs;
    delete rest.longDistance;
    return rest;
  },
  setFilters(filters: SearchOptions): void {
    write(FILTERS_KEY, filters);
  },
  /** Verkehrsmittel der Hauptmaske. Leer heißt: noch nie etwas abgewaehlt. */
  modes: (): TransportMode[] | null => read<TransportMode[] | null>(MODES_KEY, null),
  setModes(modes: TransportMode[]): void {
    write(MODES_KEY, modes);
  },
  pushHistory(from: Stop, to: Stop): RecentSearch[] {
    const list = read<RecentSearch[]>(HISTORY_KEY, []).filter(
      (h) => !(h.from.id === from.id && h.to.id === to.id),
    );
    // Auch der Verlauf speichert vollständige Namen, damit die Chips eindeutig sind.
    const next = [{ from: withStoredName(from), to: withStoredName(to), at: Date.now() }, ...list].slice(0, 6);
    write(HISTORY_KEY, next);
    return next;
  },
};
