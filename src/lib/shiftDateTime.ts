/**
 * Verbindungsseiten „Früher"/„Später": Fenster-Verschiebung statt EFA-Session.
 *
 * Warum nicht die Session von EFA (tripNext/tripPrev)? EFA liefert
 * `sessionID=0`, wenn `odvMacro` genutzt wird — die Session gibt es dann gar
 * nicht. Jede Seite ist deshalb eine eigene Suche mit verschobener Abfahrtszeit.
 *
 * Und warum mindestens eine Stunde? EFA antwortet auf „eine Minute später" mit
 * derselben Trefferliste (es richtet sich am Takt aus und liefert die
 * nächsten fünf Verbindungen ab dem Zeitpunkt). Eine 30-Minuten-Verschiebung
 * änderte die Liste deshalb nicht — „Später" sah kaputt aus, obwohl es lief.
 * Also: eine Stunde als Seite, was dem bisherigen Verhalten der Liste
 * (5 Verbindungen, meist im Stundentakt) entspricht.
 */
export const PAGE_MINUTES = 60;

/**
 * Datum + Uhrzeit gemeinsam verschieben. „Später"/„Früher" darf nicht an
 * Mitternacht stehen bleiben: eine Abfrage um 23:50 + 60 min gehört auf den
 * Folgetag, sonst liefert EFA eine Zeit vor der eigenen Anfrage.
 */
export function shiftDateTime(
  date: string,
  time: string,
  minutes: number,
): { date: string; time: string } {
  const zeitTeile = time.split(":");
  const hh = Number(zeitTeile[0]);
  const mm = Number(zeitTeile[1]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return { date, time };

  const datumTeile = date.split("-");
  const y = Number(datumTeile[0]);
  const m = Number(datumTeile[1]);
  const d = Number(datumTeile[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return { date, time };

  // Kalenderrechnung in UTC: keine Zeitzonen-Verschiebung, keine Sommerzeit-Kante.
  const base = Date.UTC(y, m - 1, d, hh, mm + minutes);
  const next = new Date(base);
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    date: `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`,
    time: `${pad(next.getUTCHours())}:${pad(next.getUTCMinutes())}`,
  };
}
