import type { Stop, StopKind } from "@/domain/stop";
import type { MessageKey } from "@/i18n/messages";

/**
 * Wie viele Treffer die Vorschlagsliste hoechstens zeigt.
 *
 * Vorher standen bis zu acht Treffer JE Art in der Liste — bei vier Arten
 * waren das 32 Zeilen in einem 320 px hohen Kasten. Baymard misst, dass
 * Nutzer ohnehin aus den ersten vier bis acht Vorschlaegen waehlen und
 * laengere Listen nur Scrollen und Auswahlstress erzeugen. Sechs Zeilen
 * passen in `--suggest-max` (22 rem) ohne inneren Scrollbalken.
 */
export const MAX_SUGGESTIONS = 6;

/**
 * Flache Relevanzliste, sortiert nach der EFA-`quality`.
 *
 * `quality` ist EFAs Relevanzwert über alle Arten hinweg (höher = besser):
 * im Mitschnitt vom 22.12. lagen Halte bei 439–480, Adressen bei 423–588
 * und Straßen bei 379–426. Deshalb entscheidet allein dieser Wert, nicht die
 * Art — vorher wurden die Arten reihum gemischt, und eine sehr gute Adresse
 * (588) stand hinter einem mittelmäßigen Halt (480). Gleiche Werte behalten
 * die Reihenfolge des Servers (stabiler Sort), fehlende `quality` landet
 * hinten. Doppelte Treffer (gleiche `id`) fallen weg — EFA liefert denselben
 * Halt gelegentlich zweimal.
 */
export function flattenStops(stops: Stop[], max: number = MAX_SUGGESTIONS): Stop[] {
  const seen = new Set<string>();
  const unique = stops.filter((stop) => {
    if (seen.has(stop.id)) return false;
    seen.add(stop.id);
    return true;
  });
  return unique
    .map((stop, index) => ({ stop, index, quality: stop.quality ?? 0 }))
    .sort((a, b) => b.quality - a.quality || a.index - b.index)
    .slice(0, max)
    .map((entry) => entry.stop);
}

export interface MatchPart {
  text: string;
  /** Teil des Suchbegriffs — wird hervorgehoben. */
  hit: boolean;
}

interface Range {
  start: number;
  end: number;
}

/**
 * Fundstellen aller Suchwoerter im Text. Mehrere Woerter werden einzeln
 * gesucht („neumarkt hauptplatz" findet beide Teile) und ueberlappende
 * Bereiche zusammengelegt, damit keine doppelten Marken entstehen.
 */
function matchRanges(text: string, query: string): Range[] {
  const lower = text.toLocaleLowerCase("de");
  const tokens = query
    .trim()
    .toLocaleLowerCase("de")
    .split(/\s+/)
    .filter((token) => token.length > 0);
  const ranges: Range[] = [];
  for (const token of tokens) {
    let from = 0;
    for (;;) {
      const index = lower.indexOf(token, from);
      if (index < 0) break;
      ranges.push({ start: index, end: index + token.length });
      from = index + token.length;
    }
  }
  if (ranges.length === 0) return [];

  ranges.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: Range[] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) {
      if (range.end > last.end) last.end = range.end;
      continue;
    }
    merged.push({ start: range.start, end: range.end });
  }
  return merged;
}

/**
 * Zerlegt einen Text in Treffer und Rest — Grundlage fuers Hervorheben des
 * getippten Teils. Farbe allein reicht nicht (WCAG 1.4.1), die Marke wird
 * deshalb zusaetzlich fett gesetzt.
 */
export function splitMatch(text: string, query: string): MatchPart[] {
  const ranges = matchRanges(text, query);
  if (ranges.length === 0) return [{ text, hit: false }];

  const parts: MatchPart[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start > cursor) parts.push({ text: text.slice(cursor, range.start), hit: false });
    parts.push({ text: text.slice(range.start, range.end), hit: true });
    cursor = range.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), hit: false });
  return parts;
}

/**
 * Art des Treffers als Einzelwort fuer die zweite Zeile. `street` faellt wie
 * bei der Suche mit `address` zusammen — EFA trennt Hausnummer und Strasse,
 * fuer die Suche ist beides eine Adresse.
 */
const KIND_LABEL: Record<StopKind, MessageKey> = {
  location: "search.groupLocation",
  stop: "search.kindStop",
  address: "search.kindAddress",
  street: "search.kindAddress",
  poi: "search.kindPlace",
};

export function kindLabelKey(stop: Stop): MessageKey {
  return KIND_LABEL[stop.kind ?? "stop"];
}
