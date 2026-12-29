# Android-Abfahrten mit Web-Suchverhalten — Design

Status: Produktrichtung am 29.12.2026 bestätigt. Technische Entscheidungen des
Agenten sind als solche markiert.

## Absicht

Die native Suche soll sich wie die Web-Suche verhalten, statt einen eigenen
„Abfahrten“-Modus zu erfinden. Eine Haltestelle als Start ist bereits eine
vollständige Anfrage: Ohne Ziel zeigt sie Abfahrten, mit Ziel eine Verbindung.
Nach einer echten Haltestellenauswahl löst die App automatisch aus.

## Ziele

- Start als Haltestelle → Abfahrten dieser Haltestelle.
- Start als Adresse, Straße, POI oder eigener Standort → Abfahrten im Umkreis
  der Koordinate, wie im Web.
- Start und Ziel → Verbindungssuche wie bisher.
- Automatische Auslösung nach echter Auswahl, nicht beim Tippen und nicht durch
  den Sekundentakt der Uhr.
- Beim Start ohne Formular: „In der Nähe“ über einen einzelnen GPS-Fix, sofern
  die Einstellung aktiv ist; keine dauerhafte Hintergrundortung.
- Abfahrtsliste mit Zeit, Countdown, Linie, Ziel, Steig, Pünktlichkeit,
  Ausfall und Meldungshinweis.
- Umkreisabfahrten gruppiert nach Haltestelle, nach Entfernung sortiert, mit
  Entfernung und Gehminuten; wenige Zeilen je Haltestelle, bei einer
  ausgewählten Haltestelle nachladbar.
- Aktualisierung alle 30 Sekunden, pausierbar und manuell auslösbar.
- Antippen einer Abfahrt öffnet den Fahrzeugverlauf oder — wenn die
  Fahrtparameter fehlen — den vorhandenen `prevStops`/`nextStops`-Ausschnitt
  wie im Web.
- Abfahrten einer Haltestelle teilen.
- System-Zurück, adaptive List-Detail-Ansicht, Prozesswiederherstellung.
- Alle Zustände dreisprachig, mit Fixtures testbar und als Goldens sichtbar.

## Nicht-Ziele

- Karte und Karteninteraktion.
- Favoriten, Verlauf, Via, Verkehrsmittel- und Detailfilter sowie die
  Ring-Schnellwahl; das ist ein eigenes Suchpaket.
- Vollständige Meldungsliste, Tarife, Begleiter.
- iOS und Play-Store-Release.

## Anti-Ziele

- Kein zusätzlicher Abfahrten-Knopf und kein neuer Suchmodus.
- Keine Suche bei jedem Tastendruck.
- Keine automatische Anfrage bei jeder Änderung der laufenden Uhr.
- Keine rohen EFA-Daten und keine zweite Abfahrtslogik außerhalb von
  `domain`/`data`.
- Keine ständige Hintergrundabfrage, wenn die App nicht sichtbar ist.

## Betrachtete Einstiege

1. **Sekundäre Aktion „Abfahrten“ in der Suche.** Einfach sichtbar, aber ein
   zusätzlicher Begriff und nicht das Web-Verhalten. Verworfen.
2. **Segmented Control „Verbindungen / Abfahrten“.** Klar, aber ein unnötiger
   Modus, der Formular und Zurück-Fluss verändert. Verworfen.
3. **Web-Regel: Start allein löst Abfahrten aus.** Gewählt.

## Such- und Auslöseverhalten

- Die Suche bleibt eine einzige Maske mit Start, Ziel, Datum und Abfahrt/Ankunft.
- Eine echte Auswahl aus der Haltestellenliste löst nach 650 ms aus.
- Tippen ohne Auswahl löst nichts aus; die Mindestlänge bleibt drei Zeichen.
- Ist nur Start gesetzt: Abfahrten, bei „Ankunft“ Ankünfte derselben Haltestelle.
- Sind Start und Ziel gesetzt: Verbindungen.
- Datum und Uhrzeit setzen das Zeitfenster, lösen aber nicht allein aus.
- Der bisherige Suchknopf entfällt. Fehlerzustände bieten „Erneut versuchen“;
  die Abfahrtsliste hat zusätzlich Aktualisieren.
- Nach dem Auslösen schließt die Suchseite, wie im Web; ein Tipp auf die
  Routenzeile öffnet sie wieder.

## Abfahrtsansicht

- Persistisches Bottom Sheet wie die Verbindungsliste; kompakt ersetzt die
  Abfahrtsliste die Verbindungsliste, expanded steht sie neben dem Verlauf.
- Kopf: „Abfahrten“/„Ankünfte“, Haltestellenname, Aktualisierungszustand und
  Schalter für automatische Aktualisierung.
- Zeile: erwartete Zeit groß, Countdown nur bei bekannter Prognose, Linienbadge,
  Ziel, Steig nur wenn fachlich brauchbar, Pünktlichkeit/Ausfall und Meldungshinweis.
- Fehlende Echtzeit bleibt „keine Echtzeit“, nie „pünktlich“.
- 30-s-Aktualisierung nur bei sichtbarem Abfahrtsbildschirm und aktivem Schalter;
  manuelles Aktualisieren ist immer möglich.
- Leer, Laden und Fehler sind sichtbar, als Live-Region angekündigt und mit
  klarer Aktion versehen.
- Antippen öffnet den Fahrzeugverlauf als eigene Route. Zurück führt zur Liste.

## Technische Architektur — Vorschlag

- `Departure`/`DeparturesResult`/`TripRun` als Kotlin-Domain-Typen; DTOs bleiben
  in `data/api/dto` und werden gemappt.
- `TimetableRepository` erhält:
  - `findDepartures(DeparturesRequest)`
  - `findTripRun(TripRunRequest)`
- Request-Typen enthalten Haltestellen-ID, Datum/Zeit in Europe/Rome,
  Ankunftsmodus und Locale.
- API: bestehende `/api/departures` und `/api/trip-run`.
- Neue Vertrags-Fixture `departures` existiert; der Fahrzeugverlauf erhält eine
  gemappte Fixture, bevor der Mapper implementiert wird.
- Debug-Repository liest `departures_ok.json` und `trip-run.ok.json`; Release
  nutzt Retrofit.
- Ein gemeinsamer Auslösepfad im `TimetableViewModel` entscheidet anhand von
  Start/Ziel, welche Anfrage läuft. Verbindungs- und Abfahrtsergebnis schließen
  sich gegenseitig aus.
- Ein `LocationProvider` kapselt den einmaligen GPS-Fix (Android
  `LocationManager`, keine Play-Services-Abhängigkeit) und ist in Tests fakebar.
- Abfahrten werden im Domain-Layer nach Haltestelle gruppiert, nach Entfernung
  sortiert und mit `perStop` begrenzt; die UI lädt bei einer gewählten
  Haltestelle weitere Zeilen nach.
- Teilen nutzt den Android-Sharesheet mit Text der nächsten Abfahrten und dem
  Web-Deep-Link auf die Haltestelle.
- Die Abfahrts-Polling-Schleife läuft im ViewModel, wird von der UI über
  Sichtbarkeit/Auto-Schalter gesteuert, ist abbrechbar und überlappt nicht.
- Die Navigation erhält `DepartureRunRoute` mit den Parametern für
  `/api/trip-run`; damit bleibt der Verlauf unabhängig von einer neu sortierten
  Abfahrtsliste und über Prozessgrenzen adressierbar.
- Persistiert werden Suchformular, gewünschter Modus und die Verlaufsparameter,
  nicht die Netzantwort. Nach Prozessneustart wird einmal nachgeladen.
- Die bestehende Sheet-/Insets-/Theme-Architektur bleibt unverändert.

## Tests und Abnahme

- Contract-Mapping aus echten Fixtures: known/unknown, Ausfall, Steig, Meldungen,
  Mitternacht und leerer Fahrzeugverlauf.
- ViewModel: Auswahl Start → genau eine Abfahrtsanfrage; Auswahl Ziel →
  Verbindung; Tippen → keine Anfrage; 650-ms-Debounce; Ergebniswechsel löscht
  das jeweils andere Ergebnis; 30-s-Takt, Pause, Sichtbarkeit, manuelles Laden,
  keine parallelen Abfragen; Prozesswiederherstellung.
- Compose: Abfahrtszeile, Leer/Laden/Fehler, Live-Regionen, Auto-Schalter,
  großer Text und lange Ziele.
- Navigation: Abfahrt → Verlauf → Zurück; Suche → Ergebnis → Zurück; Rotation
  compact/expanded; Prozess-Tod mit offenem Verlauf.
- Roborazzi: zentrale Abfahrts-Screens in 400/610/900 × 400/500/1000 dp, dunkel,
  Font Scale 1,5, de/it/en, lange Namen und alle Zustände.
- Redroid mit produktiver API: Start auswählen → Abfahrten; Ziel ergänzen →
  Verbindungen; Abfahrt öffnen → Verlauf → Zurück.

## Entscheidungen nach dem Builder-Review

- **Zeitfenster:** Die Maske behaelt einen Live-Modus. Ohne manuelle
  Datum-/Zeitwahl wird keine Zeit mitgeschickt; der Server nimmt „jetzt“, und
  jeder 30-s-Lauf fragt den aktuellen Stand. Erst eine manuelle Wahl friert
  Datum und Zeit fuer weitere Abfragen ein. Die Anzeige tickt im Live-Modus
  sichtbar weiter, ohne dadurch eine Anfrage auszuloesen.
- **Manuelle Aenderungen:** Eine manuelle Datum-/Zeitwahl oder der Wechsel
  Abfahrt/Ankunft loest nach 650 ms neu aus, wenn eine gueltige Anfrage
  vorliegt. Der reine Uhren-Tick loest nie aus.
- **Keine Haltestelle:** Fuer Adresse, Strasse, POI oder eigenen Standort wird
  `coord` an `/api/departures` geschickt, wie im Web. Fehlt eine gueltige
  Koordinate, bleibt die Suche offen und zeigt einen Fehler; es wird keine
  Haltestellen-ID erfunden.
- **Fahrzeugverlauf:** Bei vollstaendigen `stopId`/`tripKey`/`line` oeffnet der
  Tipp die eigene Verlauf-Route und laedt `/api/trip-run`. Fehlen diese Felder,
  zeigt dieselbe Detailansicht den in der Abfahrtsantwort enthaltenen
  `prevStops`/`nextStops`-Ausschnitt. Die Zeile bleibt in beiden Faellen
  antippbar, sofern mindestens ein Ausschnitt vorhanden ist.
- **Start-Naehe:** Ohne Formular wird einmalig der Standort gelesen und die
  Umkreisliste angezeigt. Die Web-Einstellung „In der Naehe beim Start“ ist
  standardmaessig an; ein eigener Schalter kommt mit dem Einstellungen-Paket.
  Kein Watch, keine Speicherung, kein Hintergrundzugriff.
- **Polling:** Es laeuft nur, solange die Abfahrtsliste tatsaechlich sichtbar
  ist. Kompakt mit offenem Verlauf pausiert es; expanded mit Liste und Verlauf
  nebeneinander laeuft es weiter. Der Auto-Schalter bleibt standardmaessig an.
- **Prozessneustart:** Die Abfahrtsliste wird einmal nachgeladen, wenn die
  wiederhergestellte Route sie zeigt. Ein wiederhergestellter Verlauf laedt
  seine Parameter separat; es gibt keine parallele Doppelanfrage derselben Art.
- **Countdown:** Er wird aus der Client-Uhr gegen `realtime ?? planned`
  berechnet, nicht aus `countdownMin`. Nur bei bekannter Prognose und bis 15
  Minuten; danach keine Zahl. Die Uhr wird fuer Tests und Goldens injiziert.
- **Alte Ergebnisse:** Beim Tippen/Leeren der Maske bleiben bereits angezeigte
  Ergebnisse bis zur naechsten erfolgreichen Ausloesung stehen; die geoeffnete
  Suchseite liegt davor. Erst die neue Antwort ersetzt sie. Ein laufendes
  Detail wird bei neuer Antwort wie bisher geschlossen.

## Was der Builder entscheiden darf

- Interne Aufteilung der ViewModel-Helfer und Polling-Implementierung.
- Genaue DTO-Feldnamen, solange der API-Vertrag eingehalten wird.
- Konkrete Compose-Bausteine für die Abfahrtszeile, solange Semantik und
  Informationshierarchie erhalten bleiben.
- Fixture-Auswahl aus echten EFA-/API-Antworten, sofern sie vor dem Mapper
  festgehalten wird.

Nicht ohne neue Produktentscheidung ändern: Web-Auslöserregel, 30-s-Takt,
Umfang ohne Umkreis/Favoriten, Pünktlichkeitsregel und Datenschutzgrenzen.
