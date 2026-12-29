# Native Android-App mit gemeinsamer Produktsprache — Design

Status: inhaltlich im Gespräch am 29.12.2026 abgestimmt. Dieses Dokument hält die
getroffenen Entscheidungen fest; technische Vorschläge des Agenten sind als solche
markiert.

## Absicht und Warum

Die vorhandene Next.js-App ist fachlich und visuell weit fortgeschritten. Gewünscht
ist jetzt eine eigenständige Android-App. Sie soll nicht wie eine generische
Material-Demo aussehen, aber auch nicht jedes Web-Detail gegen die
Android-Konventionen kopieren. Standard-Scaffoldings sind ausdrücklich erwünscht.

Die mobile Webansicht darf später erprobte native Muster übernehmen. Die
Desktop-Website bleibt mehrspaltig und auf Maus/Tastatur ausgerichtet.

## Ziele

- Native Android-App mit Kotlin und Jetpack Compose, kein WebView-Wrapper.
- Gleiche Produktstruktur, Inhalte, Markenfarben und Fachregeln wie im Web.
- Material-3-Komponenten bevorzugen, sofern sie die Aufgabe gut abdecken.
- Eine vollständige Komponentenmatrix vor dem großflächigen Umbau.
- Ein vertikaler Prototyp: Kopfzeile, kompakte und geöffnete Suche,
  Verbindungsliste im persistenten Bottom Sheet, Verbindungsdetails.
- Gemeinsame Nutzung der vorhandenen Next.js-APIs, OpenAPI-Beschreibung und
  Vertrags-Fixtures.
- Adaptive Zustände, System-Zurück, Schriftgrößen, drei Sprachen und
  Konfigurationswechsel gehören von Anfang an zum Design.
- Erprobte native Muster später selektiv in die mobile Webansicht übernehmen.

## Nicht-Ziele des ersten Arbeitspakets

- Kein vollständiger Funktionsport in einem einzigen Plan.
- Keine produktiven Änderungen an der Web-UI vor Freigabe des nativen Prototyps.
- Keine Karte, kein Fahrtbegleiter, keine Tarife, Push, Fahrtenbuch oder
  Verkehrsmeldungen im vertikalen Prototyp.
- Kein Play-Store-Release und keine CI-Veröffentlichung im ersten Paket.
- Keine iOS-Implementierung. Die API bleibt dafür offen, die UI wird nicht
  vorzeitig auf einen gemeinsamen kleinsten Nenner gezwungen.

## Anti-Ziele

- Keine zweite EFA-Anbindung und kein EFA-Wire-Format im Android-Client.
- Kein generisches Material-Purple und keine Dynamic-Color-Vorgabe, die die Marke
  ungewollt verändert.
- Keine native Vervielfachung von React-Dateien um ihrer selbst willen.
- Kein Pixel-Klon, der Standard-Zurück, TalkBack, IME, Insets oder große Schrift
  verschlechtert.
- Keine Android-Bottom-Navigation ohne echte top-level Ziele.
- Keine Android-Form auf die Desktop-Website zwängen.
- Keine Live-EFA-Aufrufe in automatisierten Tests.

## Betrachtete Ansätze

1. **Trusted Web Activity:** geringster Aufwand und ein Deployment, aber keine
   native Compose-Oberfläche und keine direkte Antwort auf den jetzt gewählten
   Weg.
2. **Capacitor mit remote geladener Web-App:** gemeinsamer UI-Code und mögliches
   iOS später, aber WebView- und Push-Integrationsgrenzen.
3. **Native Kotlin-/Compose-App:** zwei UI-Implementierungen und versionierte App
   Releases, dafür echte Plattformkomponenten. Dieser Ansatz wurde gewählt.

Für die Komponenten wurden ebenfalls zwei Möglichkeiten betrachtet:

- Das Web-Sheet und alle anderen Web-Bausteine möglichst exakt nachbauen.
- Native Scaffoldings verwenden und nur fachliche Spezialbausteine individuell
  implementieren. Diese Variante wurde gewählt.

## Produkt- und Interaktionsentscheidungen

### Shell

- Die Kopfzeile wird eine `TopAppBar` mit Logo, lokalisiertem App-Namen,
  Meldungen und Einstellungen. Meldungen und Einstellungen dürfen im Prototyp als
  vorhandene, aber noch nicht implementierte Aktionen ausgeblendet werden; keine
  funktionslosen Buttons.
- Das persistente Ergebnis- und Detailblatt verwendet auf kompakten Breiten
  `BottomSheetScaffold`: vollbreit, unten angedockt, oben gerundet, ohne Scrim.
- Die Karte ist im Prototyp eine ruhige Platzhalterfläche mit klarer Kennzeichnung
  in der Vorschau, keine falsche Live-Karte. Der Produktcode hängt keine
  MapLibre-Abhängigkeit ein, bevor das Kartenpaket beginnt.
- Auf erweiterten Breiten erscheinen Liste und Detail in einer adaptiven
  Navigation-3-Szene. Auf kompakten Breiten bleibt das Detail im persistenten
  Sheet und ersetzt dort die Liste; die Kartenfläche bleibt darüber sichtbar.

### Suche

- Nach einer erfolgreichen Verbindungssuche ist die Maske eine kompakte
  Routenzeile mit Start, Ziel und Öffnen-Affordance.
- Die geöffnete Suche ist eine eigene Navigation-3-Destination mit Start/Ziel,
  Datum/Zeit und Suchaktion. Via, Favoriten und detaillierte Filter gehören erst
  zum anschließenden Port und sind im Prototyp nicht sichtbar.
- Haltestellenvorschläge beginnen ab drei getrimmten Zeichen, nach 300 ms
  Debounce. Veraltete Antworten werden verworfen; alte Treffer dürfen nur bei
  derselben Suchanfrage während eines Refetches sichtbar bleiben.
- Eine Suche ist nur mit Start und Ziel möglich. Danach schließt die Maske und die
  Ergebnisliste startet auf Peek.
- Datum und Zeit folgen der Fahrplanzone `Europe/Rome`, nicht der zufälligen
  Zeitzone des Testgeräts.

### Ergebnisse und Details

- Verbindungszeilen sind eigene Compose-Komponenten. Zeiten, Dauer, Umstiege,
  Echtzeit und Linienketten behalten ihre Informationshierarchie.
- `LineBadge` bleibt ein fachliches Badge; Material `Badge` ist dafür semantisch
  ungeeignet.
- „Pünktlich“ erscheint ausschließlich bei bekanntem Echtzeitstatus. Fehlende
  Echtzeit ist nicht gleich `delayMin = 0`.
- Fußwege zählen nicht als Fahrt-Umstieg.
- Ein Tipp auf eine Verbindung öffnet deren Details. System-Zurück führt von den
  Details zur Liste, aus der Suche zum vorigen Zustand und schließt zuerst die
  oberste Ebene. Ein aufgezogenes persistentes Sheet wird zuerst auf Peek
  zurückgeführt, sofern keine weiter oben liegende Destination offen ist.
- Auswahl, Suchtexte, offene Destination und Sheet-Stufe überleben Rotation und
  Prozesswiederherstellung. Netzdaten dürfen nach Prozesswiederherstellung neu
  geladen werden; ein veralteter ausgewählter Index wird dabei verworfen.

### Web-Rückübertragung

- Die Entscheidung erfolgt pro Komponente: `behalten`, `mobil angleichen` oder
  `gemeinsam neu ausrichten`.
- Kandidaten sind vollbreites Sheet, kompakte Suche, Touch-Ziele, Abstände sowie
  Lade- und Auswahlmuster.
- Desktop-Struktur und Desktop-Interaktionen bleiben erhalten.
- Jede spätere Web-Änderung erfüllt die bestehenden Token-, Katalog-, Test- und
  Design-Sheet-Regeln.

## Technische Architektur — Vorschlag des Agenten

- Das Android-Projekt liegt im selben Repository unter `android/`.
- Vorgeschlagene Application-ID und Kotlin-Namespace: `com.fugjoo.fahrplan`.
  Diese ID ist vor einer Store-Veröffentlichung ausdrücklich zu bestätigen.
- Vorgeschlagenes Minimum: Android 8.0 / API 26. `compileSdk` mindestens 36.
  Diese Untergrenze ist vor der Veröffentlichung anhand der Zielgeräte zu prüfen.
- Kotlin, Jetpack Compose, Material 3, Navigation 3, Lifecycle `ViewModel` und
  `StateFlow`, Kotlin Coroutines, Hilt, DataStore und Kotlin Serialization.
- HTTP über Retrofit/OkHttp; deserialisiert werden ausschließlich die eigenen
  API-Verträge. Abhängigkeiten werden auf stabile, miteinander kompatible
  Versionen festgelegt, nicht auf gerade verfügbare Alphas.
- `BuildConfig.API_BASE_URL` hat den produktiven Standard
  `https://fahrplan-suedtirol.vercel.app` und kann lokal ohne Secret
  überschrieben werden. Der Debug-Prototyp bindet zum reproduzierbaren
  Gerätefluss gebündelte Vertrags-Fixtures; die Release-Variante bindet den
  echten API-Client.
- Native Netz-DTOs werden auf eigene Kotlin-Domain-Typen gemappt. TypeScript-
  Domain-Code wird nicht ausgeführt; seine Fixtures und Tests dienen als
  Spezifikation.
- Die drei Sprachen sind `de`, `it`, `en`; nicht erkannte Sprachen fallen auf
  Englisch zurück. EFA-Namen kommen weiterhin vom Server, es gibt keine
  Ortsnamen-Übersetzungstabelle.
- Statisches Marken-Light/Dark-Theme aus den semantischen Web-Tokens; Dynamic
  Color ist standardmäßig aus. Archivo/Bricolage werden als Marken-Schriften
  verwendet und auf Material-Typorollen abgebildet.
- Keine Farb-Literale in einzelnen Composables. Ein Generator hält die native
  Theme-Ausgabe mit `src/styles/tokens.css` synchron; generierte Dateien werden
  erkannt und geprüft statt von Hand gepflegt.
- Navigation 3 besitzt den Back Stack. Dialoge und modale Sheets nutzen ihre
  natürliche Dispatcher-Hierarchie; keine eigene `ComponentActivity`-Dispatcher-
  Implementierung und kein Deaktivieren von Activity-Recreation.

## Komponentenmatrix

Quelle sind alle produktiven Dateien unter `src/components/`, ergänzt durch
`tools/design-sheet/lib/catalog.json`, Screenshots und Tests. Der Katalog allein
ist nicht vollständig.

Jede Zeile enthält:

- Web-Datei, Modul und Verwendungsort,
- Aufgabe und sichtbare Zustände,
- zu bewahrendes Verhalten,
- Compose-/Material-/Native-Gegenstück,
- individuellen Anteil,
- Kategorie `standard`, `gebrandet`, `fachlich` oder `plattform`,
- Web-Entscheidung `behalten`, `mobil angleichen`, `gemeinsam neu ausrichten`,
- responsive Regel, Accessibility und Textgrenzen,
- Testnachweis und spätere Umsetzungsphase.

Die Matrix wird in Grundlagen, Shell, Suche, Sheets, Ergebnisse, Abfahrten,
Details, Meldungen, Einstellungen, Fahrtenbuch, Begleiter, Karte und PWA/Plattform
gegliedert. PWA-Installationskomponenten haben kein natives Gegenstück und werden
als `entfällt/native Plattformfunktion` statt als fehlerhafte Portierung markiert.

## Test- und Abnahmestrategie

- JUnit4 für Kotlin-Domainregeln und ViewModels; Coroutines-Test für Debounce,
  Abbruch und veraltete Antworten.
- Repository-Tests mit den vorhandenen JSON-Fixtures; keine echten EFA-Aufrufe.
- Compose-Behavior-Tests mit Robolectric für Suche, Auswahl, Fehler, Zurück und
  Zustandswiederherstellung.
- Navigationstests für Suche, Liste/Detail, Zurück und synthetischen Back Stack.
- Compose-Preview-Screenshots für Telefon, Foldable und Tablet sowie Light/Dark,
  Font Scale 1,5 und lange deutsche/italienische/englische Texte.
- Die konkrete Screenshot-Einrichtung richtet sich nach der vom aktuellen
  Projekttemplate erzeugten AGP-Version; kein AGP-Upgrade nur für Screenshots.
- Ein kurzer Gerätefluss auf der vorhandenen Redroid-Instanz prüft Suche →
  Ergebnis → Detail → Zurück. Dafür ist kein AVD und keine neue Docker-Anlage
  nötig; ein fehlender Container wird als Setup-Befund gemeldet. Redroid-
  Screenshots ersetzen keinen Gestentest auf Hardware.
- Bestehende Web-Gates bleiben unverändert: `npm run typecheck`, `npm run lint`,
  `npm test`; bei späteren Web-Änderungen zusätzlich E2E und Design-Check.

## Spätere Pakete in fester Reihenfolge

1. Komponentenmatrix und vertikaler Prototyp (dieser Planungsgegenstand).
2. Freigabe des Prototyps durch den Nutzer anhand von Screenshots und Gerätefluss.
3. Vollständige Suche, Abfahrten, Details und Plattformfunktionen.
4. MapLibre Native und Karteninteraktionen.
5. Fahrtbegleiter inklusive portierter Reducer-Fixtures, Datenschutzgrenzen und
   nativer Push-Zustellung; dafür ist der serverseitige Begleiter-Vertrag zu
   erweitern, ohne Web Push zu brechen.
6. Meldungen, Tarife, Fahrtenbuch, Einstellungen und restliche Spezialzustände.
7. Selektive Angleichung des mobilen Webs und Aktualisierung seines Design-Sheets.
8. Erst danach Release-Planung, Store-Signatur, App Links und optionale iOS-
   Entscheidung.

## Was der Builder selbst entscheiden darf

- Konkrete stabile Dependency-Versionen und templatebedingte Gradle-Dateinamen.
- Interne Implementierung einer Navigation-3-Szene, solange Sheet-/Adaptive- und
  Zurück-Verhalten den genannten Regeln entsprechen.
- Aufteilung großer Kotlin-Dateien in kleinere Composables und fokussierte Tests.
- Mock-/Fake-Implementierungen, solange Tests niemals EFA oder produktive
  Schreib-Endpunkte aufrufen.

Nicht ohne neue Produktentscheidung ändern: App-ID, Mindestversion nach einem
Release, Sprach-/Ortsregeln, Echtzeitsemantik, Datenschutz des Begleiters,
Scoping der Web-Angleichung und die native Sheet-Grundstruktur.
