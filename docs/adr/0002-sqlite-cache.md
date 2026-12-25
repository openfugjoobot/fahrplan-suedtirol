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
