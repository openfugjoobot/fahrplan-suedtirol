# AGENTS.md — fahrplan·südtirol

Fahrplan-Frontend für Südtirols öffentliche Verkehrsmittel. Next.js 15
(App Router), React 19, TypeScript strict, Tailwind 4. Die Daten kommen
ausschließlich vom EFA-Server der STA (`https://efa.sta.bz.it/app`).

Diese Datei ist für Agenten und Menschen gleichermaßen: was hier steht,
ist bindend. Das README beschreibt das Produkt, `docs/adr/` die
Entscheidungen, `CONTRIBUTING.md` die Testpflichten.

## Kommandos

```bash
npm run dev            # http://localhost:3000
npm run typecheck      # tsc --noEmit, dann tsconfig.strict.json (strenge Index-Regel)
npm run lint           # ESLint
npm test               # Vitest, ein Lauf
npm run test:e2e       # Playwright (Desktop + Mobile, inkl. axe)
npm run build          # next build
```

Vor jedem Commit muss `npm run typecheck && npm run lint && npm test`
grün sein. Ein roter Test ist ein Blocker, nicht ein Kommentar im Commit.

**`noUncheckedIndexedAccess` gilt für den ganzen Anwendungscode.**
`tsconfig.strict.json` prüft `src/**` mit der strengeren Regel: `liste[i]` ist
`T | undefined`, jeder Zugriff muss geprüft werden. Über den ganzen Baum waren
es 415 Stellen (gemessen 22.12.), davon ~250 in Tests — die sind behebbar, aber
nicht nötig: die Tests stehen im `exclude`, weil sie Fixtures bauen und
`fixtures[0]` dort sicher ist, wenn die Fixture daneben steht. Neuer Code in
`src/` fällt unter die Regel, sobald er geschrieben ist.

## Sicherheit

- **HTML aus EFA wird sanitisiert** (`src/efa/sanitize.ts`, `sanitize-html`).
  Kein `dangerouslySetInnerHTML` ohne vorherige Bereinigung. Erlaubte Tags:
  p, br, b, i, strong, em, u, s, ul, ol, li, a, span, div, h1–h6, blockquote,
  pre, code, table, thead, tbody, tr, th, td, img. Links bekommen automatisch
  `target="_blank" rel="noopener noreferrer"`.
- **Security Headers** in `next.config.ts`: CSP, X-Frame-Options DENY,
  X-Content-Type-Options nosniff, Referrer-Policy, Permissions-Policy.
  CSP erlaubt 'unsafe-inline' für Scripts (Theme-Boot, MapLibre-Worker) —
  mittelfristig durch Nonces ersetzen.
- **Health-Check** gibt 503 zurück, wenn EFA nicht erreichbar ist.

## Schichtung — nicht umgehen

```
src/efa/        EFA-Wire-Format: client, endpoints, mappers, fixtures
src/domain/     reine Typen und Regeln (kein EFA, kein React)
src/server/     Use-Cases + SQLite-TTL-Cache
src/app/api/    dünne Route Handler (Zod → Use-Case → JSON)
src/hooks/      Zustand und Datenabruf (React Query)
src/lib/        Helfer ohne UI (Datum, Label, Text, Geo)
src/components/ UI nach Domäne
```

Abhängigkeiten zeigen in eine Richtung: `domain` kennt niemanden, `efa`
mappt hinein, `components` konsumiert nur Domain-Typen. **Wire-Formate
verlassen `efa/` nie.** Braucht die UI ein Feld, gehört es in `domain/`
und wird im Mapper gesetzt — nicht als `any` durchgereicht.

Neue EFA-Felder immer erst als Fixture festhalten (`CONTRIBUTING.md`),
dann mappen. Nichts aus dem Gedächtnis über EFA-Verhalten kodieren.

## Harte Regeln

- **Pünktlichkeit:** „pünktlich" darf nur bei `Punctuality.kind === "known"`
  gerendert werden. Das ist per Union erzwungen (ADR 0004) — nicht
  aufweichen, nicht mit `delayMin === 0` abkürzen.
- **Farben:** keine Farb-Literale außerhalb `src/styles/tokens.css`.
  Kein `text-white`/`bg-white` in Komponenten (rote Linie:
  `src/styles/__tests__/no-raw-colors.test.ts`); Schrift auf farbiger
  Fläche über `--on-line`, `--on-delay` bzw. die passenden Tokens.
  Neue Tokens in **beiden** Themes definieren, sonst fallen sie still zurück.
- **Icons:** nur über `components/ui/Icon` mit den mitgelieferten Namen
  (`import-lucide.mjs` erzeugt `lucide.ts`).
- **Ortsnamen:** nur aus EFA (`mainLoc`, `STOP_NAME_WITH_PLACE`, über `omc`
  verknüpft — ADR 0006). Keine eigene Übersetzungstabelle, kein
  Sprachwörterbuch für Orte.
- **Persistenz:** Favoriten, Verlauf, Filter, Ticketwahl, Fahrzeuge,
  Meldungs-Gelesen und Push-Abmeldung liegen in `localStorage` unter
  `fahrplan:*` (zentral in `src/lib/storageKeys.ts`), dazu der aktive
  Fahrtbegleiter unter `fahrplan:companion`; frühere `sta-mbk:*`-Keys
  werden beim Lesen automatisch migriert. Ausnahme: die Darstellung steht
  unter `fahrplan-theme`. Keys sind Vertrag mit den Bestandsnutzern
  (ADR 0003) — nicht ohne Migration umbenennen. Keine Accounts einführen.
- **Abfahrts-Echtzeit** steht in `realDateTime`, nicht in `dateTime.rtTime`.
  Fehlt sie, sagt die UI „keine Echtzeit" — sie erfindet nichts.
- **Früher/Später** ist keine EFA-Session, sondern je Seite eine eigene
  Suche mit verschobenem Zeitfenster (`lib/shiftDateTime`, `PAGE_MINUTES`).

## Fahrtbegleiter (ADR 0007)

- Der Kern ist `src/domain/companion.ts`: ein reiner Reducer. **Keine Uhr,
  kein `fetch`, kein React** — `now` und `clockMin` kommen von außen, sonst
  sind die Fälle (verpasster Anschluss, Ausfall, Ankunft) nicht testbar.
- **Position bleibt im Gerät.** Die Geofence läuft nur bei sichtbarer Seite
  (`watchPosition`), wird nie gespeichert und nie an den Server geschickt —
  auch dann, wenn der Begleiter geschlossen ist, solange ein Plan aktiv und
  der Standort-Schalter an ist. Das Karten-Folgen bleibt an die geöffnete
  Ansicht gebunden. Der Server kennt nur Plan und Phasenstand. Der
  **Standort-Knopf im
  Begleiter** (Fadenkreuz im Titel) schaltet die Ortung — inklusive
  Karten-Folgen und schon vor dem Fahrtbeginn (Wunsch 21.12.; vorher war er
  bis zum Einstieg deaktiviert).
- **Jeder GPS-Fix geht sofort durch den Reducer** (`positionOnly`): Er
  aktualisiert die Geofence-Wechsel — **Verlassen** des Einstiegshalts
  (Einstieg) und **Erreichen** des Zielhalts (Ankunft) —; zeitgesteuerte
  Meldungen bleiben dem 25-s-EFA-Takt vorbehalten. Vor dem Einstieg läuft
  derselbe genaue 5-s-Takt wie während der Fahrt — sonst stand der Reducer nie
  „im Fangradius", und der Fußweg bzw. die Fahrt begann beim Losgehen nicht
  automatisch (Wunsch 21.12.). Ankunft zählt erst nach `COMPANION.arriveDwellMs`
  (15 s) im Zielradius: ein einzelner Fix im Vorbeifahren schließt die Etappe
  nicht ab. Das Verlassen des Zielradius bleibt der zweite Weg (gemeldet 19.12.).
- **Das Radius-Wissen überlebt Auswertungen ohne Fix.** `lastFromDistanceM` /
  `lastToDistanceM` werden nur mit einem gemessenen Abstand überschrieben.
  Vorher setzte jeder 25-s-Takt sie auf `null`, wenn gerade kein Fix im Ref
  stand (Tab-Wechsel, Watch-Timeout) — und genau dann, wenn man den Halt
  verließ oder ausstieg, war „wir waren im Radius" weg (gemeldet 22.12.).
  `atToSince` (Verweilzeit am Ziel) und `missedAt` (nach „Fahrt verpasst?"
  zählt Weggehen nicht mehr als Einstieg) sind ebenfalls rein lokal und gehen
  wie die Abstände nie an den Server (`forServer`).
- **Fangradien sind versteckt.** Kein eigener Knopf, keine Kennzeichnung,
  **standardmäßig aus**. Wer sie sehen will, hält den Standort-Knopf 550 ms
  (langer Druck) oder tippt ihn zweimal schnell (`GEOFENCE_LONG_PRESS_MS` /
  `GEOFENCE_DOUBLE_TAP_MS` in `CompanionView`; der Doppeltipp nimmt den ersten
  Tipp zurück, damit sich die Ortung dabei nicht ändert). Sie kommen aus dem
  Plan (`companionStopRadii`), nicht aus der Ortung. Neuer Plan setzt sie
  wieder aus.
- **Einstieg in der UI:** Symbol neben „Teilen“ in den Verbindungsdetails
  (und im Fahrzeugverlauf), Eintrag „Fahrtbegleiter“ in der Kopfzeile — nur
  bei aktiver Fahrt, sonst ausgeblendet. Die
  Vollansicht (`components/companion/CompanionView`) ersetzt die Suchspalte
  bzw. mobil das `DragSheet` (peek/full) und zeigt Status, die **gewählte
  Etappe** als Perlenkette und die Etappenwahl als festen Fuß. Fußwege sind
  Etappen (planbasierte Ankündigung vor dem Start, kein EFA-Verlauf). Keine
  Leiste unter der Kopfzeile, kein Riesenknopf.
- **Kompass** (`components/companion/CompanionCompass`): Knopf neben dem
  Karten-Knopf in der Statusschale. Er holt die Karte nach vorn (mobil das
  Blatt auf `peek`, wie „Auf der Karte zeigen") und legt einen **großen,
  durchsichtigen** Peilring über die Kartenfläche: Himmelsrichtungen auf dem
  Ring und einen kurzen Pfeil zum **Fokus-Halt** des Abschnitts (Einstieg bzw.
  Ausstieg — dieselbe Wahl wie die große Haltestellen-Zeile). Entfernung und
  Ziel (kurzer Haltestellenname aus `shortStopName`, `map-pin`-Icon inline
  davor, Ort aus `placePrefix` klein darunter — wie im Abfahrtskopf) stehen
  dicht beieinander und klein IM Ring, aber **unter dem Mittelpunkt** — kein
  Panel, nur leicht transparente Schrift (82 %) mit kräftigem Hof. Der Block
  bleibt schmal (62 % des Rings), damit kein Buchstabe der drehenden Rose
  hineinragt. Der Ring zeichnet **keinen eigenen Mittelpunkt**: den Standort
  zeigt der Kartenmarker, und der Pfeil beginnt mit Abstand zum Zentrum, deckt
  ihn also nicht zu. Die Fläche ist
  `pointer-events-none`, die Karte scheint durch und bleibt bedienbar; nur der
  Schließen-Knopf fängt Tipps ab. Der Ring **zentriert sich genau auf den
  Punkt, auf den die Kamera schaut** (beim Folgen der eigene Standort): er
  spannt denselben sichtbaren Streifen auf wie der Karten-Fokus
  (`leftInset`/`topInset`+`PAD_TOP` aus `map/fitPadding`/`bottomInset`,
  `container-type: size` + `cqmin` mit `vmin`-Rückfall). Er folgt dem
  **Gerätekurs** aus `DeviceOrientation` (`src/lib/compass.ts`,
  `useDeviceHeading`); ohne Sensor oder bei abgelehnter iOS-Erlaubnis dient die
  Kartenausrichtung als Ersatz, und der Hinweis sagt, warum. Drehungen laufen
  über einen stetigen Winkel (`useSmoothAngle`), damit der Sprung 359°→1°
  nicht einmal herumspult. Der Kurs ist reine Rechnung (keine Bibliothek), die
  Events fragen wir nur aus einer Nutzergeste ab.
- **Der Server nimmt den Einstieg nach der Abfahrt an.** Bei geschlossener App
  gibt es keine Ortung; „verpasst" ist dort bewusst keine Aussage.
- **Eigener Store** (`src/server/companion/store.ts`), nicht der
  Meldungs-Store: der Begleiter-Lauf (jede Minute) und der Meldungs-Lauf
  (alle 10 Minuten) würden sich sonst gegenseitig überschreiben. Beim
  Zurückschreiben frisch lesen und je Fahrt zusammenführen (Client-Stand
  gewinnt bei neuerem `clientSeenAt`), sonst gehen Starts/Korrekturen verloren.
- **`tag` = Ereignisschlüssel.** Client und Server dürfen dasselbe Ereignis
  melden; das Gerät zeigt es nur einmal.
- **Keine SIRI-Refs mit EFA-IDs verknüpfen** (`it:apb:ScheduledStopPoint:…`
  gegen `66000468`): zwei Namensräume. Fortschritt nur aus EFA-Verlauf.
- Aufräumen: 15 Minuten nach dem Ziel, spätestens nach 24 Stunden. Neue
  Ereignisarten gehören in den Reducer, in `src/lib/companionText.ts` und in
  **alle drei** Sprachkataloge.
- Der Minutentakt läuft über den Host-Cron (`scripts/companion-watch.sh`) mit
  `COMPANION_CRON_SECRET` aus `~/.config/fahrplan-companion.env`. Der
  Dispatch-Endpunkt akzeptiert daneben weiterhin `CRON_SECRET`; kein Secret
  gehört ins Repo.

## Zurück-Taste (Android-Navigationsleiste, Browser)

Zurück schließt die oberste offene Ebene, statt die Auskunft zu verlassen
bzw. die installierte App zu schließen. Der Mechanismus liegt in
`src/lib/backStack.ts` (Stapel) und `src/hooks/useBackLayer.ts` (Anbindung):
Jede offene Ebene bekommt einen eigenen History-Eintrag (`pushState` mit
`__fpBack`, **gleiche URL**), `popstate` schließt die oberste Ebene, und
Schließen per X/Escape baut den Eintrag mit `history.go(-n)` wieder ab.
Kein Reload, kein Query-Parameter — die Auskunftsseiten müssen statisch
bleiben (siehe „PWA-Manifest").

Ebenen: Tarife, Meldungen, Kompass, Fahrtbegleiter, Uhrzeit/Filter, Detail
(Verbindung bzw. Fahrzeugverlauf), Ergebnisse, Suchfeld der Schnellwahl
(`schnellwahl-suche`: Lupe/Plus offen — Zurück schließt nur das Feld),
Schnellwahl (nur wenn aktiv umgeschaltet; der Rückweg überschreibt die
gespeicherte Vorliebe **nicht**),
Haltestellen-Popup (`MapView.maplibre`), Fahrzeug-Popup (`VehicleOverlay`)
sowie Einstellungen und Fahrtenbuch (`AppShell`). Am Wurzelpunkt bleibt es
beim Browser-Verhalten.

Regeln beim Erweitern:

- Immer den **logischen Zustand** registrieren
  (`useBackLayer(key, offen, close)`), nie die gerenderte Fläche: dieselben
  Sheets existieren mobil und auf dem Desktop, sonst entstehen doppelte
  Einträge.
- `key` ist stabil und pro Ebene eindeutig; neue Ebenen gehören in die Liste
  in `TimetableApp` (bzw. an den Ort, wo der Zustand liegt).
- Bewusst keine Ebene: Blattstufe `peek`/`full` (das ist Ziehen),
  `sheetPraesent` (Austrittsanimation) und `active` (Route auf der Karte).
- Tests: `src/lib/__tests__/backStack.test.ts`,
  `src/hooks/__tests__/useBackLayer.test.tsx` und
  `e2e/back-navigation.spec.ts` (Desktop + Mobil).

## Änderungen an der API

Route Handler bleiben dünn: Zod-Parsing → ein Use-Case → `cachedJson`.
Neue Route heißt: Zod-Schema, Use-Case in `src/server/usecases/`,
Integrationstest und ein Eintrag in der API-Tabelle im README.
Cache-Header gehören in `src/lib/http.ts`, nicht in die Route.

## Tests

| Änderung | Pflicht |
|---|---|
| Mapper oder Domain-Regel | Unit-Test, EFA-Fall als Fixture |
| neue API-Route | Integrationstest + Zod-Schema |
| Komponentenverhalten | Testing Library |
| Nutzerfluss | Playwright-Spec in `e2e/` |

Tests laufen gegen Fixtures, nie gegen das echte EFA. Für E2E gilt:
`playwright.config.ts` startet den Dev-Server selbst.

**Kartenklicks lassen sich nicht ueber das DOM pruefen** (Stand 30.10.):
seit der MapLibre-Umstellung malt die Karte in WebGL, es gibt keine
`.stop-dot`-Knoten. Die Karte meldet deshalb selbst, was ein Klick getroffen
hat (`onPointClick`, `window.__hit`, siehe `src/components/map/mapHit.ts`).
Ein Raster ueber den Bildschirm funktioniert nicht (gemessen 30.10.: 336
Versuche, kein Treffer), weil die Karte je Lauf mit anderem Ausschnitt startet
und die Halte rund 7 px gross sind.

Die E2E-Helfer in `e2e/helpers/map.ts` projizieren deshalb die echten
Haltestellen aus `window.__stops` per `map.project()`, ziehen die
Canvas-Position (`getBoundingClientRect`) hinzu und pruefen den Treffer ueber
`__hit`. Damit sind `map-stops`, `platforms`, `popup-pick`, `popup-close` und
`map-usable` wieder gruen, ohne festen Ausschnitt und ohne Banner-Wegklicken.
`warteAufKarte` wartet zusaetzlich, bis MapLibre die Haltestellen wirklich
gerendert hat — `__stops` allein ist nur der App-Zustand.

## Karte und Darstellung

**Suchfeld in Maske und Schnellwahl:** Die Vorschlagsliste erscheint erst
**nach eigener Eingabe** und ab drei Zeichen (`MIN_STOP_QUERY`,
`StopCombobox`). Beim Fokussieren darf kein Kasten aufgehen — auch kein
leerer: EFA sucht unter drei Zeichen gar nicht, und in der Suchmaske war genau
das die Unruhe, die dort niemand wollte (Vorgabe 22.12.). Unterhalb der Grenze
steht eine einzelne Zeile („Mindestens 3 Zeichen") statt einer Liste.

Die Liste ist **eine flache Relevanzliste** (höchstens sechs Treffer,
sortiert nach EFAs `quality` absteigend, `stopSuggestions.ts`), keine
Gruppenblöcke: vier Überschriften kosteten fast die halbe Karte, und Baymard
misst, dass ohnehin aus den ersten vier bis acht gewählt wird. `quality` ist
EFAs Relevanzwert über alle Arten hinweg (höher = besser); gleiche Werte
behalten die Server-Reihenfolge, fehlende `quality` landet hinten. Vorher
wurden die Arten reihum gemischt, dann stand eine sehr gute Adresse (588)
hinter einem mittelmäßigen Halt (480). Der getippte
Teil ist hervorgehoben (fett **und** Markenfarbe, nicht Farbe allein). Der
Stern steht **neben** dem `option`-Knopf, nicht darin — verschachtelte
Bedienelemente waren invalides HTML und für Screenreader unerreichbar.

In der Schnellwahl steht das Feld **im Kartenfluss**, nie als Overlay: Der Ring
tritt per Raster (`grid-rows-[0fr]` + `inert`) zur Seite, die Liste wächst in
der Karte. Deshalb gibt es keinen seitenweiten Blur mehr, und die Tastatur kann
keine Treffer verdecken. Die Höhe kommt aus `useVisualViewportHeight`
(`--suggest-max`), weil iOS das Layout-Viewport bei offener Tastatur nicht
verkleinert. Titelzeile „Ort suchen" bzw. „Neuer Favorit" — vorher
unterschieden sich Lupe und Plus nur durch ein Datenattribut. Der Zurück-Pfeil
links schließt das Feld (derselbe Schritt wie die Zurück-Taste), das X im Feld
leert nur den Text; solange das Feld offen ist, weicht auch der
Modus-Indikator am Kartenfuß.

Der Umschalter setzt `data-theme` am `<html>`. Die Karte folgt über einen
MutationObserver in `TimetableApp`: hell → `standard`, dunkel → `contrast`,
Satellit bleibt Satellit. Der Kartenstil selbst wechselt in
`MapView.maplibre.tsx`.

**Dort nicht mit `if (!map.isStyleLoaded()) return;` aussteigen.** Genau das
ließ den Wechsel verloren gehen, wenn in dem Fenster umgeschaltet wurde, in
dem der Stil noch lud — die Karte blieb hell, bis die Seite neu geladen wurde
(gemeldet 12.11.). Stattdessen den Wechsel an `load` hängen und den Listener
beim Aufräumen lösen.

**Quellen und Layer gehören in `addLayers()`** — nicht in den `load`-Handler.
`setStyle` räumt alles weg, was der Stil mitbringt, und `load` feuert danach
nie wieder. Als die `addSource`-Aufrufe nur im Handler standen, war die Karte
nach jedem Kartenwechsel ohne Haltestellen (gemeldet 12.11.). `addLayers()` ist
idempotent und läuft auf beiden Wegen: erster Start und Stilwechsel.

**Desktopspalten:** Drei 420-px-Spalten (Liste, Detail, Preise) brauchen
1332 px. Darunter übernehmen die Preise den Platz des Details bei 456 px;
`max-w: calc(100vw - 480px)` hält beide Spalten im Fenster. Karten füllen ihre
Spalte (`Sheet` hat `md:w-full`, nicht mehr fix 420 px) und dürfen schrumpfen
(`min-w-0`), sonst laufen sie über und werden abgeschnitten. Genau EIN Element
zeichnet Radius und Schatten — die Karte selbst, nicht zusätzlich der
Positions-Wrapper (doppelter Schatten im Dunkelmodus, gemeldet 07.12.).

**Die Kartenbedienung ist nativ** (seit 23.12.): `NavigationControl` (Zoom +
Kompass) und `GeolocateControl` aus MapLibre, unten rechts über der
Attribution, angebunden in `useMapControls`. Vorher baute `AppShell` dieselben
Knöpfe selbst nach — mit Nord-/Kurs-Knopf (`north`/`heading`/`free`), eigenem
Fadenkreuz und Aufklapp-Schalter. Das ist ersatzlos weg (Wunsch 23.12.:
„native MapLibre/Protomaps-Kartenbedienung, nicht die nachgebaute").
Konsequenzen, die man kennen muss:

- **Die Karte dreht frei.** Es gibt keinen Modus, der die Ausrichtung vorgibt,
  also auch keine Rotationssperre; der Kompass ist der Rückweg nach Norden.
  Der Gerätekurs-Modus ist entfallen — der Kompass im Fahrtbegleiter
  (`CompanionCompass`) dreht weiterhin mit dem Kurs, ersatzweise mit der
  Kartenausrichtung (`useMapBearing`).
- **Beschriftung über `MapOptions.locale`** (`mapLocale.ts`), nicht am DOM:
  MapLibre liest die Tabelle nur im Konstruktor und beschriftet den
  Standort-Knopf erst asynchron nach. Nachträgliches Setzen von `title` wird
  überschrieben.
- **Kein zweiter Standortpunkt:** `showUserLocation: false` — der Punkt kommt
  aus `useMapUserLocation` und hängt auch am Begleiter. `trackUserLocation`
  ist aus, es gibt kein Dauerfolgen.
- **Die Kamera fährt das Control** (`trackUserLocation: false`, kein
  `fitBoundsOptions`-Eingriff): der Standort-Knopf zentriert auf die Position
  und lässt den Zoom, wie er ist. Bewusst nativ — die frühere eigene Zentrierung
  mit `LOCATION_FOCUS_ZOOM` und Insets ist damit weg.
- **Beschriftet und fokussierbar:** die Knöpfe stehen im Accessibility-Baum
  und in der Tab-Reihenfolge. `mapA11y` versteckt nur noch Maßstab und
  Attribution; die Karte liegt deshalb im DOM weiterhin NACH dem Inhalt.
- **Mobil weichen die Knöpfe dem Blatt:** `MapView` setzt `data-sheet` am
  Kartencontainer, die Regel steht in `styles/maplibre-popup.css` (`max-width:
  767px`, Desktop immer). MapLibres `maplibre-gl.css` lädt NACH unseren Regeln —
  gleich spezifische Maße brauchen `!important`. Der Kompass-Pfeil ist eine
  Maske in `--ink-muted`; invertiert wäre die Nordspitze im Dunkelmodus
  unsichtbar.
- Zur Reihenfolge in der Ecke ist nichts zu tun: bei `bottom`-Positionen hängt
  MapLibre jeden neuen Control VOR die vorhandenen ein, die Attribution steht
  also unten. (`column-reverse` wäre falsch — es dreht eine bereits richtige
  Reihenfolge um.)

Der Aufklapp-Schalter ist mit der eigenen Reihe entfallen; die Regel „Aufklappen
verkleinert die Suchkarten" (Wunsch 21.12.) gilt nicht mehr.

**Die Kamera fährt wie der Standort-Knopf** (ADR 0009). Jede Bewegung — Fokus,
Route, Etappe, Fahrspur, Fahrzeug, Vorschau — geht über
`camera/apply.ts` und ist dort ein `map.flyTo` mit `curve 1.42` und
`speed 1.8` (MapLibres Vorgabe 1.2, bewusst die Haelfte schneller). Kein
`maxDuration` (MapLibre setzt dann `duration = 0`, die Karte springt), keine
eigene `easing`, kein `essential` (sonst ignoriert MapLibre „Bewegung
reduzieren"). `camera/decision.ts` entscheidet nur noch „nichts oder Fahrt" —
die Regeln dort (Zoomdeckel 13/16, Toleranzen, Sichtbarkeit im Streifen)
bleiben. Das Nachziehen nach einem Layoutwechsel **wartet, bis die Fahrt
steht**: mitten in der Fahrt liefert `getCenter()/getZoom()` eine
Zwischenstufe, und die festzuschreiben ließ das Einpassen „irgendwohin"
springen (25.12.: Neumarkt–Melag bei z16 statt z8.7). `e2e/map-camera.spec.ts`
hält fest, dass wirklich animiert wird; die Unit-Tests mocken MapLibre und
sehen einen Sprung nicht.

**Die Kartenvorschau auf der Landing Page baut nichts nach.** `MapPreview`
ruft `addLayers` und `settleAppLayers` aus `components/map` auf, lädt die Halte
über `loadStopsInBounds` und schickt die Demo-Verbindung durch
`applyConnection`/`applyDim` — dieselben Ebenen, Farben und derselbe gedämpfte
Zustand wie in der Auskunft. Eigene `map.addLayer`-Aufrufe dort sind verboten
(`src/components/landing/__tests__/mapPreviewLayers.test.ts`): als Kopie hatte
die Vorschau schon Cluster, Beschriftung und zuletzt die Fussweg-Punktierung
verloren, und alle Halte waren bus-blau.

## PWA-Manifest

Es gibt genau EIN Manifest: `src/app/[locale]/manifest.webmanifest/route.ts`,
verlinkt ueber `metadata.manifest` in `[locale]/layout.tsx`. **Keine
`src/app/manifest.ts` anlegen** — Next nimmt file-based metadata VOR dem
Layout-Export, und die Wurzeldatei hat damit alle Sprachen ueberschrieben
(Ursache des Installationsfehlers vom 12.11.: im HTML von `/de/fahrplan` stand
`start_url: /de/landing`). `src/app/__tests__/manifest.test.ts` haelt das fest.

`start_url` ist die Auskunft (`/de/fahrplan`, `/it/orari`, `/en/timetable`),
bewusst ohne Query-Parameter — mit `?source=pwa` bietet Chrome nur noch
„Verknuepfung erstellen" an. `AppEntryRedirect` auf der Landing Page ist nur
noch fuer alte Installationen da.

**`scope: "/"` muss im Manifest stehen.** Ohne `scope` gilt der Ordner der
`start_url` (`/de/`, `/it/`, `/en/`); der Sprachwechsel in der installierten App
fuehrte dann aus dem Navigationsbereich heraus, und Android oeffnete einen
Browser-Tab (Custom Tab) mit Web-Leiste statt in der App zu bleiben (gemeldet
13.12.: „auf Italienisch und Englisch erscheint oben die Webleiste"). `scope`
deckt alle Sprachen ab, `start_url` bleibt die Auskunft der Installationssprache.

**Die Auskunftsseiten muessen STATISCH sein.** Ein `async`-Page-Modul oder
`await searchParams` macht die Seite dynamisch; dann streamt Next, und der
Manifest-Link landet im `<body>` — Chrome meldet `no-manifest` und bietet
keine Installation an (Ursache des Fehlers vom 12.11. auf `/de/fahrplan`).
Weiterleitungen (Altpfade, Sprachumleitung) gehoeren in `src/middleware.ts`.
Pruefen: Chrome DevTools → Application → Manifest, oder CDP
`Page.getInstallabilityErrors` — `no-manifest` darf nicht auftauchen.

## Betrieb

- **Primär Vercel**, Region `fra1`, `https://fahrplan-suedtirol.vercel.app`.
  Das ist die Hauptadresse; `fahrplan.fugjoo.com` leitet nur noch dorthin um
  und wird abgeschaltet — neue Links und Doku-Einträge auf die `vercel.app`.
  Auf Vercel gibt es keine gemeinsame Platte → dort cached das CDN
  (`s-maxage` + `stale-while-revalidate`), der Prozess-Cache ist flüchtig.
  Deploy: `vercel deploy --prod --yes`.
- **Sekundär Docker** auf dem Server: `scripts/deploy.sh`, Container auf
  Port 3210, SQLite im Volume `cache-data`. Das Skript prunt nach dem Build —
  ohne das wächst `/var/lib/docker` um ~1 GB pro Deploy (ENOSPC, 22.10.).
- Health: `GET /api/health` prüft auch die EFA-Erreichbarkeit.
- `.env.local` und `.vercel/` bleiben lokal. Keine Secrets in Commits,
  Docs oder Logs. `EFA_BASE_URL` und `CACHE_DB_PATH` sind die einzigen
  relevanten Variablen (`CACHE_DB_PATH` beim Build auf `/tmp` legen,
  sonst kollidiert der Build mit dem laufenden Container: `npm run build:ci`).

## Arbeitsweise im Repo

- Branch ist `main`, und der CI-Workflow (`.github/workflows/ci.yml`) hört
  auf `main` (Stand 08.12.). Die CI testet, sie deployt nicht — Deploy ist
  Handarbeit (siehe „Betrieb").
- Commit-Stil: `type(scope): summary`, Deutsch, keine Umlaute im Subject
  (bisherige Historie). Ein Commit = eine Sache.
- Remote ist `origin`: `github.com/openfugjoobot/fahrplan-suedtirol`, privat,
  Default-Branch `main`. Das Repo gehört dem Konto `openfugjoobot`, und `git`
  nimmt das AKTIVE gh-Konto: Ist `fugjoo` aktiv, antwortet GitHub „Repository
  not found“ und der Push scheitert. Standard ist seit 08.12.
  `openfugjoobot` als aktives Konto (`gh auth switch --user openfugjoobot`);
  nach einem Wechsel auf `fugjoo` also vor dem Push zurückwechseln. Kein
  neues Remote raten und keines anlegen.
- **Design-Sheet:** `docs/design/design-sheet.pdf` ist erzeugt, nicht getippt.
  Quelle ist `tools/design-sheet/` (eigenes Vite-Projekt, aus `tsconfig.json`
  und ESLint ausgenommen), Aufruf `npm run design:sheet`. Farben, Radien und
  Dauern werden beim Bauen aus `tokens.css` gelesen — wer Tokens ändert, baut
  das PDF im selben Commit neu. Das Werkzeug liegt außerhalb von `src/`, also
  auch außerhalb der Schichtregeln.
- Wegwerfskripte (Mitschnitte, Screenshots, Debug) gehören nach `/tmp`,
  nicht ins Repo. `public/landing/raw/` ist bewusst nicht eingecheckt.
- `data/`, `.next/`, `test-results/` sind generiert — nicht anfassen,
  nicht committen.

## Wenn du unsicher bist

Lies zuerst das passende ADR, dann den Mapper, dann den Test. EFA-Verhalten
ist oft kontraintuitiv (drei verschiedene Echtzeit-Felder, sprachgemischte
Ortsnamen, Steige ohne Namen). Lieber eine Fixture mehr aufnehmen als eine
Annahme in den Code schreiben.
