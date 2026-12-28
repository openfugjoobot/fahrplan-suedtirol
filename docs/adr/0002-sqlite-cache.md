# ADR 0002 — SQLite-Cache statt In-Memory-Map

## Kontext

Der Prototyp cachete EFA-Antworten in einer `Map`, die bei jedem Neustart
verschwand und nicht prüfbar war. Gleichzeitige identische Anfragen trafen EFA
jeweils einzeln.

## Entscheidung

`TtlCache` speichert JSON-Werte in SQLite mit einer Ablaufspalte und fasst
gleichzeitige Fehlschläge für denselben Schlüssel zu einem Upstream-Aufruf
zusammen.

## Folgen

- Der Cache überlebt Neustarts und ist mit jedem SQLite-Client prüfbar.
- TTLs gelten je Endpunkt (`src/server/cache/store.ts → TTL`).
- Paging (`tripNext`) wird bewusst nicht gecacht; die Session läuft weiter.
- Auf Vercel gibt es keine gemeinsame Platte: dort cached das CDN
  (`s-maxage` + `stale-while-revalidate`), der Prozess-Cache ist flüchtig.

## Nachtrag — Aufräumen (Audit 2026-12)

Ein TTL ist keine Löschung. Vorher entfernte `get()` nur den Schlüssel, der
gerade gelesen wurde; ein Eintrag, den niemand erneut anfragt, blieb für immer.
In einem Entwicklungsstand lag `data/cache.db` bei 156 MB, zu 100 % aus
abgelaufenen Zeilen, der älteste fünf Tage alt. Im Container wächst das Volume
`cache-data` genauso, weil dort `CACHE_DB_PATH` auf die Datei zeigt.

Seitdem:

- `set()` ruft nach `PRUNE_EVERY` Schreibvorgängen `pruneExpired()` auf
  (`DELETE … WHERE expires_at <= now`), ein Index auf `expires_at` macht das
  billig.
- Neue Datenbanken entstehen mit `auto_vacuum = INCREMENTAL`; bestehende
  Dateien bleiben groß, wachsen aber nicht weiter (SQLite nutzt freie Seiten
  wieder). Einmalig `VACUUM` gibt den Platz an das Dateisystem zurück.
- Schlüssel, die aus der URL kommen, sind in ihrer Länge begrenzt
  (`src/app/api/params.ts`). Vorher konnte ein Aufrufer beliebig viele
  Schlüssel erzeugen — jeder mit einem EFA-Aufruf und einem Eintrag.

