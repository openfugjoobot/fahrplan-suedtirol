/**
 * Sprachen der App.
 *
 * Deutsch und Italienisch sind die Sprachen des Landes, Englisch ist die
 * Rueckfallsprache: ohne erkannte Browsersprache (und bei allem, was keine
 * unserer Sprachen ist) zeigen wir Englisch.
 */
export const LOCALES = ["de", "it", "en"] as const;

export type Locale = (typeof LOCALES)[number];

/** Ohne erkannte Sprache: Englisch. */
export const DEFAULT_LOCALE: Locale = "en";

/** Merkt sich die gewaehlte Sprache fuer den naechsten Besuch. */
export const LOCALE_COOKIE = "fahrplan-locale";

/** Sprachkuerzel fuer `Intl` (Zeit-/Datumsformate). */
export const INTL_LOCALE: Record<Locale, string> = {
  de: "de-DE",
  it: "it-IT",
  en: "en-GB",
};

/**
 * Adresse der Fahrplanauskunft je Sprache.
 *
 * „fahrplan" ist ein deutsches Wort; in der italienischen und englischen
 * Fassung war es bis 30.10. stehengeblieben (`/it/fahrplan`, `/en/fahrplan`) —
 * sichtbar in jeder geteilten URL und beim Teilen eines Links.
 *
 * Die Segmente muessen zu den Ordnern unter `src/app/[locale]/` passen
 * (`fahrplan`, `orari`, `timetable`). Wer hier etwas aendert, benennt dort um.
 */
export const APP_PATH: Record<Locale, string> = {
  de: "fahrplan",
  it: "orari",
  en: "timetable",
};

/** Vollstaendiger Pfad der Auskunft in dieser Sprache, ohne fuehrendes `/`. */
export function appPath(locale: Locale): string {
  return `${locale}/${APP_PATH[locale]}`;
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * Sprache fuer EFA. Nachgemessen am 25.10. an Bozen: `language=de` liefert
 * „Bozen, Bahnhof Bozen", `language=it` „Bolzano, Stazione di Bolzano" —
 * `language=en` dagegen ebenfalls Italienisch, EFA hat keine englischen Daten.
 * Englisch faehrt deshalb mit den deutschen Namen.
 */
/** Die zwei Sprachen, die EFA kennt. */
export type EfaLanguage = "de" | "it";

export function efaLanguage(locale: Locale): EfaLanguage {
  return locale === "it" ? "it" : "de";
}

/**
 * Browsersprache aus `Accept-Language`. Gesucht wird der erste Treffer in der
 * Reihenfolge der Gewichtung — „it-CH;q=0.9,de;q=0.8" ergibt Italienisch.
 * Unbekannte Sprachen werden uebersprungen, nicht als Treffer gewertet.
 */
export function detectLocale(acceptLanguage: string | null | undefined): Locale {
  const header = String(acceptLanguage ?? "");
  if (!header) return DEFAULT_LOCALE;

  const eintraege = header
    .split(",")
    .map((teil) => {
      const [tag, ...params] = teil.trim().split(";");
      const q = params
        .map((p) => p.trim())
        .find((p) => p.startsWith("q="));
      const quality = q ? Number(q.slice(2)) : 1;
      return { tag: tag.trim().toLowerCase(), q: Number.isFinite(quality) ? quality : 0 };
    })
    .filter((e) => e.tag && e.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const { tag } of eintraege) {
    // "de-AT" -> "de"
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

/** Sprache aus einem URL-Segment (erstes Segment, fuehrender Schraegstrich egal). */
export function localeFromPathname(pathname: string): Locale | null {
  const first = pathname.split("/").filter(Boolean)[0]?.toLowerCase();
  return isLocale(first) ? first : null;
}
