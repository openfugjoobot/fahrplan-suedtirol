# ADR 0006 — Ortsnamen kommen ausschließlich aus EFA

Entscheidung: Ortsnamen werden nie aus einer eigenen Zuordnungstabelle
übersetzt. Quelle ist allein EFA (`XML_COORD_REQUEST`, `XML_STOPFINDER_REQUEST`).

Begründung: EFA ist je Endpoint unterschiedlich sprachig. `XML_COORD_REQUEST`
liefert den Ort deutsch im Attribut `STOP_NAME_WITH_PLACE`. Beim
`XML_STOPFINDER_REQUEST` (mit `odvSugMacro`) tragen nur Haltestellen
(`anyType: "stop"`) das deutsche Feld `mainLoc`; Straßen, POIs und Adressen
haben kein deutsches Ortsfeld und in `ref.place` die italienische Fassung
("Bressanone" statt "Brixen"). Verknüpft sind beide über `omc`
(Gemeindeschlüssel).

Abgeleitet wird deshalb aus EFA-Daten derselben Antwort: der deutsche
Gemeindename (`mainLoc`) der Haltestellen einer `omc` gilt für die
Straßen-Einträge derselben `omc`. Innerhalb einer Antwort geschieht das in
`src/efa/mappers/coord.ts` und `src/efa/mappers/stopFinder.ts`.

Bewusst in Kauf genommen: Fehlt eine Haltestelle der Gemeinde in derselben
Antwort (z. B. bei einer Suche nach dem italienischen Gemeindenamen), bleibt
für Straßen-Einträge die italienische Fassung stehen. Es wird nichts erfunden
und keine zusätzliche Anfrage gestellt.

Verworfen: eine statische italienisch/deutsche Gemeindeliste im Repo (externe
Datenquelle, Pflegeaufwand, Widerspruch zur EFA-only-Regel).

Datum: 2026-10-23
