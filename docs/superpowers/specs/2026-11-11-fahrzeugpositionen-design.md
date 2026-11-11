# Fahrzeugpositionen auf der Karte — Design

Stand 2026-11-11. Genehmigt von Ivan in der Unterhaltung („alle Fahrzeuge, keine
Filter", „offenes Popup soll mitwandern", „die ID des Stop bitte nicht vom
`it:22021…`-Code ableiten"). Nachgeliefert: keine zweite Haltestellenquelle,
der Stop-Ref geht so weiter, wie er im Feed steht; im Popup keine Abfahrten
(„brauche keine Abfahrten bei Fahrzeugen", 20:21).

## Ziel

Die Karte zeigt die Positionen aller laufenden Fahrzeuge aus dem SIRI-VM-Feed
der STA (`https://efa.sta.bz.it/siri-lite/vehicle-monitoring`) und aktualisiert
sie alle 5 Sekunden. Jedes Fahrzeug ist auf der Karte als Symbol mit
Liniennummer erkennbar; ein Tipp öffnet ein Popup mit den Angaben der Fahrt.
Ein- und ausgeschaltet wird die Anzeige im Einstellungsmenü über eine Checkbox.

## Nicht-Ziele

- Keine Filter nach Gattung, Linie, Operator oder Ausschnitt. Alle Fahrzeuge,
  immer alle.
- Keine Route/Vorhersage je Fahrzeug auf der Karte (vergl. `trip-run`).
- Keine Änderung am bestehenden Haltestellen-Popup, am Haltestellenfluss, an
  der Suche oder an `dmRequest.ts`.

## Befund am Feed (gemessen 2026-11-11, 19:11–19:22)

`GET https://efa.sta.bz.it/siri-lite/vehicle-monitoring` liefert
`application/json`, ~362 kB roh, **~31 kB mit gzip** (der Server komprimiert
bereits, `Content-Encoding: gzip`, wenn der Client `Accept-Encoding` schickt).
291 `VehicleActivity`-Einträge. Einhüllung:

```
Siri.ServiceDelivery → ResponseTimestamp
     VehicleMonitoringDelivery → VehicleActivity[]   (Objekt, kein Array-Wrapper)
```

Je Fahrzeug relevant:

| Feld | Beispiel | Nutzung |
|---|---|---|
| `MonitoredVehicleJourney.PublishedLineName` | `"313"` | Liniennummer am Symbol und im Popup |
| `MonitoredVehicleJourney.LineRef` | `"313"` | nur Fallback für die Nummer |
| `MonitoredVehicleJourney.DirectionName` | `"Pflersch Val di Fleres"` | Popup: Fahrtrichtung |
| `MonitoredVehicleJourney.VehicleRef` | `"5318"` | Popup: Fahrzeugnummer |
| `MonitoredVehicleJourney.OperatorRef` | `"SASA"` | Popup: Betreiber, Teil des Schlüssels |
| `MonitoredVehicleJourney.FramedVehicleJourneyRef.DatedVehicleJourneyRef` | `…:27` | **Schlüssel** der Fahrt (im Mitschnitt 291× eindeutig) |
| `VehicleLocation.Longitude` / `.Latitude` | `"11.4442"` / `"46.9176"` | Position |
| `Delay` | `"PT30S"` | Popup: Verspätung |
| `MonitoredCall.StopPointRef` | `"it:22021:2164:0:2760"` | **nur für den Namen des Halts, unverändert** |
| `MonitoredCall.VehicleAtStop` | `"false"` | Popup: „am Halt" |
| `RecordedAtTime` | `…T18:10:42.647Z` | Popup: Stand der Meldung |

`ProductCategoryRef` ist bei allen Einträgen `"Unbekannt"` — unbrauchbar.

### Identität eines Fahrzeugs

`VehicleRef` ist **nicht** eindeutig: im Mitschnitt doppelt je Operator
(`BGP 8212`, `BGP 8211`, `SASA 469`), und Nummernkreise überlappen zwischen
Operatoren. Der stabile Schlüssel ist deshalb
**`FramedVehicleJourneyRef.DatedVehicleJourneyRef`** — im Mitschnitt 291 von
291 eindeutig. An ihm hängen Popup-Identität, `select` in React Query und die
Regel „aus dem Feed verschwunden → Popup zu".

## Der Stop-Ref: unverändert durchreichen, nichts ableiten

`MonitoredCall.StopPointRef` steht in zwei Schreibweisen im Feed — `it:apb:ScheduledStopPoint:it:22021:2164:0:2760`
und `it:22021:2164:0:2760`. Der Mapper fasst den Wert nur als String ab:
kein Prefix-Abschneiden, kein Zählen der Doppelpunkte, kein Blick auf das
letzte Segment.

**Das Popup zeigt keine Abfahrten** (Ivan, 20:21). Damit gibt es im
Fahrzeug-Popup keinen `/api/departures`-Aufruf, keinen `getDepartures`-Pfad
mit einem Ref und keine Annahme darüber, welche Ref-Form EFA akzeptiert.
`dmRequest.ts`, die Abfahrts-Route und der Haltestellenfluss bleiben
unberührt.

Nebenbefund aus der Prüfung, nur zur Doku: von den 266 unterschiedlichen Refs
im Feed liefern 264 über die bestehende Abfahrts-API Ergebnisse; leer sind
`at:47:64657:0:1` (österreichischer Halt) und `it:22021:2176:0:5338` (keine
Fahrten im Fenster). Relevant wird das erst, falls Abfahrten später doch
dazukommen.

`VehicleRef` (Kurznummer am Fahrzeug) bleibt ein reines Anzeigefeld.

### Name des Halts

Für „nächster Halt: <Name>" im Popup genügt ein Lookup über
`XML_STOPFINDER_REQUEST` mit `type_sf=any` und dem Ref als `name_sf` — derselbe
Weg, den `findStops` schon geht. Ein neuer dünner Handler
`/api/vehicle-stops?ref=…` liefert nur `{ name, place, gid }`, gecacht wie
`/api/stops` (`TTL.stops`, 300 s). Das Ergebnis liegt pro Ref in React Query
unter `["vehicleStop", ref]` und läuft einmal je gesehenem Halt, nicht bei
jedem Tick. Scheitert der Lookup, zeigt das Popup statt des Namens nichts —
ein roher Ref ist keine Auskunft.

## Bauweise

```
src/domain/vehicle.ts                     neuer Typ `Vehicle`
src/efa/endpoints/vehicles.ts            Abruf (eigener fetch, gzip) + Timeout
src/efa/mappers/vehicles.ts              Wire → Domain
src/efa/__fixtures__/vehicles.ok.json    Mitschnitt, gekürzt auf ~15 Fahrzeuge
src/server/usecases/vehicles.ts          Use-Case mit Cache (TTL 4 s)
src/app/api/vehicles/route.ts            Zod → Use-Case → `noStoreJson`
src/app/api/vehicle-stops/route.ts       Ref → Name/Ort (XML_STOPFINDER, TTL 300)
src/lib/http.ts                          neuer Helfer `noStoreJson`
src/hooks/useVehicles.ts                 React Query, refetchInterval 5000
src/components/map/vehiclesLayers.ts     Quelle + Layer, ohne DOM/ohne Laufzeit
src/components/map/VehiclePopupCard.tsx  Inhalt des Popups
src/components/map/libreVehiclePopup.ts  Öffnen/Schließen/Nachführen des Popups
src/components/track/VehicleTrack.tsx    Client-Insel in MapView: Poll + Draw + Popup
src/components/shell/AppShell.tsx        Menüzeile „Fahrzeuge" + Schalter
src/components/TimetableApp.tsx          Zustand + Hook-Wiring
```

### Gattung: aus zwei Icons, nie geraten

`ProductCategoryRef` ist nutzlos, und die Liniennummer verrät die Gattung
nicht: `1` ist Stadtbus (Gries), `1` ist auch die Seilbahn Kohlern, `435.1`
ist Zug *und* Bus. Erschwerend: Liniennummern sind zwischen Betreibern nicht
eindeutig (`210` fährt bei SASA und SIMOB, `431` bei BGP und SIMOB).

Deshalb zwei Symbole, die niemanden täuschen:

- **Bus-Symbol** als Grundsymbol für jedes Fahrzeug (`bus-front`-Form).
- **Zug-Symbol** nur, wenn `OperatorRef === "STA"` — das ist im Feed die
  einzige Stelle, an der die Gattung belastbar ist (alle 291 Einträge:
  RAI/SASA/BGP/PIZ/KSM/SIMOB sind Busbetreiber, STA fährt die Züge).

Farbe: `palette.lines.bus` für alle. Zwei Farben anhand einer Vermutung wären
auf einer Karte mit 291 Punkten eine Behauptung, die man nicht widerrufen
kann. Das Symbol trägt die Liniennummer; die Farbe trägt nur „Fahrzeug".

### Darstellung auf der Karte

Eine GeoJSON-Quelle `vehicles` ohne Cluster, ein Feature je Fahrt mit
`id = DatedVehicleJourneyRef`, `line`, `train (bool)`.

Drei Layer:

- `vehicles-halo`: `circle`, Radius 12, Kartenfarbe, 1 px — hebt den Punkt auf
  jeder Basemap ab.
- `vehicles-dot`: `symbol` mit dem Icon-Bild (`bus-front` bzw. `train-front`),
  18 px, `icon-anchor: center`.
- `vehicles-label`: `symbol`, `text-field ["get","line"]`, 10 px fett, weiß mit
  Halo in der Kartenfarbe, `text-anchor: left`, Offset 12 px — direkt neben
  dem Symbol, wie eine Linien-Badge.

291 DOM-Marker bei 5 s wären bei jedem Tick über tausend Layout-Vorgänge; die
GeoJSON-Quelle tauscht nur `setData` und MapLibre zeichnet in einem Frame.

Bilder kommen beim Aufbau der Karte über `map.addImage(..., { sdf: false })`
aus einem Canvas; die Pfade stammen aus `lucide.ts` (dieselben wie `Icon`),
damit kein neues Asset ins Repo wandert. Farbe: `palette.lines.bus` für den
Kern, weiße bzw. `palette.pinSurface` Fahrzeugkontur — in beiden Themes
geprüft über `npm run preview:map`.

### Popup

`VehiclePopupCard` benutzt dieselbe Hülle und Optik wie `StopPopupCard`
(`.stop-popup`, `maxWidth 280`, `offset 14`, kein Close-Button):

- Kopf: Linien-Badge (Optik von `LineBadge`, `compact`), darunter
  `DirectionName` und Betreiber; rechts „Stand HH:MM" aus `RecordedAtTime`
  (Europe/Rome).
- Zeile: Fahrzeug `VehicleRef`, Verspätung aus `Delay` (`PT30S` → „+0 min" bzw.
  „pünktlich" *nur* über `Punctuality`-Regeln der Domain, nicht über
  `Delay === 0`). Bei `VehicleAtStop` „am Halt".
- „Nächster Halt": Name aus dem Ref-Lookup. Keine Abfahrtsliste, kein
  `/api/departures`-Aufruf (Ivan, 20:21).

**Mitwandern:** Ein offenes Popup behält seinen React-Root. Jeder 5-s-Tick
ruft `popup.setLngLat(newLatLng)` und `root.render(<VehiclePopupCard .../>)`
mit den neuen Werten — kein `unmount`/`mount`. Der Halt-Name wird über
`["vehicleStop", ref]` ohnehin nur einmal geholt, der Tick wechselt lediglich
Fahrzeugdaten und Position. Verschwindet die Fahrt aus dem Feed, schließt das
Popup: eine Position ohne Daten wäre eingefroren und falsch.

Die Popup-Fläche ist bewusst schmaler als das Haltestellen-Popup: Kopf,
drei Zeilen, fertig — keine Liste, kein Aktionspaar Start/Ziel.

### Schalter

Im Zahnrad-Menü eine dritte Zeile auf Stufe 1, direkt unter „Darstellung":
Symbol `bus`, Beschriftung aus dem Katalog (`shell.vehicles`), rechts die
aktuelle Wahl (`shell.vehiclesOn` / `shell.vehiclesOff`). Ein Tipp schaltet
um und lässt das Menü offen, damit man die Karte sofort sieht.

Alle Texte (Menüzeile, An/Aus, Popup-Labels) liegen in
`src/i18n/messages/{de,en,it}.ts` — de ist Pflicht, en und it werden
mitgezogen, weil `en.ts`/`it.ts` sonst typenseitig aus dem Katalog fallen
(`MessageKey`-Union).

Zustand in `localStorage` unter `sta-mbk:vehicles` (Wert `"1"`/`"0"`,
Standard aus), wie ADR 0003 es für `sta-mbk:*` verlangt.

### Polling und Cache

- Client: `useQuery({ queryKey: ["vehicles"], refetchInterval: 5000,
  enabled: vehiclesOn, staleTime: 0, refetchIntervalInBackground: false })`.
  Im Hintergrund-Tab pausiert es; beim Zurückkommen holt React Query sofort.
- Route: `noStoreJson` — neu in `src/lib/http.ts` neben `cachedJson`, mit
  `Cache-Control: no-store`. `cachedJson` bleibt für die bestehenden Routen
  unverändert.
- Server-Cache 4 s (`TTL.vehicles = 4`) fängt parallele Browser-Ticks ab,
  damit 291 Clients nicht 291 Upstream-Abrufe je 5 s auslösen. Auf Vercel ist
  der Prozess-Cache flüchtig (pro Instanz), das ist hier gewollt: er ist nur
  ein Burst-Dämpfer, keine Datenquelle.
- Egress: ~31 kB gzip je Tick, bei einem offenen Tab rund 0,37 MB/min. Der
  Abruf geht beim Client über `/api/vehicles` (kein Cross-Origin vom Browser
  zu STA, damit die Route die Menge notfalls zentral begrenzen kann).
- Fehlschlag: die zuletzt gezeichneten Fahrzeuge bleiben stehen, das Popup
  zeigt „Stand HH:MM" mit dem echten Alter. Keine leere Karte bei Aussetzer.

## Tests

| Teil | Art |
|---|---|
| Mapper SIRI-VM → Vehicle (fehlende `VehicleLocation`, `Delay`-Parsing, `train` aus Operator) | Unit, Fixture |
| Stop-Ref bleibt byte-gleich (kein Trim/Abschneiden) | Unit, Fixture |
| `/api/vehicle-stops` mappt Lookup auf `{name, place, gid}` | Unit, gemockter Abruf |
| Schlüssel `DatedVehicleJourneyRef` bei doppeltem `VehicleRef` | Unit, Fixture |
| Use-Case cached, reicht Fehler weiter | Unit, gemockter Abruf |
| Popup zeigt Linie, Ziel, Betreiber, Fahrzeug, Halt — und **keine** Abfahrten | Testing Library |
| Popup fragt `/api/departures` nicht an | Testing Library (fetch-Spy) |
| Popup wird bei neuem Zustand nachgeführt, ohne zweiten Root | Testing Library |
| Schalter wechselt und schreibt `sta-mbk:vehicles`; Texte aus dem Katalog | Testing Library (`AppShell`) |
| `noStoreJson` setzt `no-store` | Unit (`lib/__tests__/http.test.ts`) |

E2E: kein neuer Spec. Kartenklicks sind im WebGL nicht zuverlässig prüfbar
(AGENTS.md); die Prüfung bleibt bei Unit und Testing Library.

## Offene Punkte, die der Plan klärt

- Ob der Nachführ-Effekt in `VehicleTrack.tsx` als `useEffect` neben dem
  Kartenaufbau lebt oder an denselben `map.on("click")`-Block anhängt; das
  hängt daran, wie `MapView.maplibre.tsx` die Fahrzeug-Props bekommt (eigene
  Client-Insel vs. Prop-Durchreichung).
- Genaue Symbolform hell/dunkel — im Plan als Schritt mit Vorschau über
  `npm run preview:map`.
