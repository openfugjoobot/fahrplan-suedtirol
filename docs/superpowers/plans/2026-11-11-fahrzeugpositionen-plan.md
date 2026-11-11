# Fahrzeugpositionen auf der Karte — Plan

Design: `docs/superpowers/specs/2026-11-11-fahrzeugpositionen-design.md`
Stand: 2026-11-11. Reihenfolge ist bindend — jede Stufe ist für sich grün.

## Stufe 0 — Fixture

1. Mitschnitt `https://efa.sta.bz.it/siri-lite/vehicle-monitoring` nach `/tmp/vm.json`.
2. Ein Skript (nicht ins Repo) wählt ~15 Fahrzeuge: je Operator mindestens
   eines, dazu die drei doppelten `VehicleRef` (`BGP 8211/8212`, `SASA 469`),
   eines ohne `VehicleLocation`, eines mit `Delay: "PT0S"`, eines mit
   `VehicleAtStop: "true"`.
3. Ergebnis nach `src/efa/__fixtures__/vehicles.ok.json`.
4. Verifikation: `jq '.ServiceDelivery.VehicleMonitoringDelivery.VehicleActivity | length'` = 15.

## Stufe 1 — Domain und Mapper (TDD)

1. Test `src/efa/mappers/__tests__/vehicles.test.ts`:
   - Linie, Richtung, Betreiber, Fahrzeug, Position werden übernommen.
   - `Delay: "PT30S"` → `delaySec: 30`, `"PT0S"` → `0`, fehlend → `null`.
   - `train` ist `true` genau bei `OperatorRef === "STA"`.
   - **Stop-Ref byte-gleich**: beide Schreibweisen kommen unverändert an,
     `"it:apb:ScheduledStopPoint:it:22021:2164:0:2760"` bleibt inklusive Prefix.
     (Nur für den Halt-Namen — Abfahrten gibt es im Popup nicht, Ivan 20:21.)
   - `VehicleLocation` fehlt → Fahrzeug fällt heraus (nicht auf 0/0 setzen).
   - `id` = `DatedVehicleJourneyRef`; bei doppeltem `VehicleRef` zwei
     verschiedene IDs.
2. `src/domain/vehicle.ts`: `Vehicle { id, line, direction, operator, vehicleRef, lon, lat, delaySec, nextStopRef, atStop, recordedAt, train }`.
3. `src/efa/mappers/vehicles.ts` implementieren, bis der Test grün ist.
4. `npm run typecheck && npm test`.

## Stufe 2 — Abruf und Use-Case

1. `src/efa/endpoints/vehicles.ts`: eigener `fetch` (der SIRI-Endpunkt ist kein
   EFA-Endpunkt), `Accept-Encoding` nicht gesetzt (Node holt gzip selbst),
   `AbortSignal.timeout(8000)`, Basis-URL über `SIRI_BASE_URL` mit
   Standardwert, damit Tests sie austauschen können.
2. Test `src/server/__tests__/usecases.test.ts` erweitern (Muster dort):
   `getVehicles()` liefert die gemappten Fahrzeuge, ein zweiter Aufruf in der
   Cache-Zeit ruft den Abruf **nicht** erneut, Fehler werden weitergeworfen.
3. `src/server/usecases/vehicles.ts`, `TTL.vehicles = 4` in `store.ts`.
4. `npm run typecheck && npm test`.

## Stufe 3 — Route

1. `src/lib/__tests__/http.test.ts`: `noStoreJson` setzt
   `Cache-Control: no-store` und antwortet mit JSON.
2. `noStoreJson` in `src/lib/http.ts` (neben `cachedJson`, das unangetastet bleibt).
3. `src/app/api/vehicles/route.ts`: Zod (nur `locale`, sonst nichts), Use-Case,
   `upstreamError` bei Fehlern.
4. Zweite, schmale Route `src/app/api/vehicle-stops/route.ts`: `ref` (min. 1
   Zeichen, keine Formpflicht — der Ref geht unverändert an EFA), Use-Case
   `getVehicleStop` mit `XML_STOPFINDER_REQUEST`/`type_sf=any`,
   `cachedJson(…, TTL.stops)`. Antwort `{ name, place, gid }` oder 404.
   Test: gemockter Abruf liefert Treffer, leerer Treffer → 404, Cache greift.
5. Einträge in der API-Tabelle im README (beide Routen).
6. Verifikation: Dev-Server starten,
   `curl -i localhost:3000/api/vehicles` → 200, `Cache-Control: no-store`,
   > 200 Fahrzeuge; `curl "localhost:3000/api/vehicle-stops?ref=it:22021:2164:0:2760"`
   → `name: "Bozen, Eurac"`.

## Stufe 4 — Layer (ohne UI-Verdrahtung)

1. `src/components/map/vehiclesLayers.ts`: `vehiclesSourceSpec()`,
   `vehiclesToFeatures(vehicles)`, `addVehicleLayers(map, palette)`.
   Keine Laufzeitobjekte importieren, nur Typen (Muster: `stopsLayers.ts`).
2. Test `src/components/map/__tests__/vehiclesLayers.test.ts`:
   Feature-Form, `id`, `train`-Flag, leere Eingabe → leere FeatureCollection.
3. Verifikation in der Kartenvorschau: `npm run preview:map`, Bild in hell und
   dunkel prüfen (Label neben Symbol, Kontur sichtbar).

## Stufe 5 — Popup

1. `VehiclePopupCard.tsx` nach Vorbild `StopPopupCard.tsx`; Texte aus
   `i18n/messages` (erst de, dann en/it, `MessageKey`-Union zieht nach).
2. `libreVehiclePopup.ts` mit `openVehiclePopup(map, vehicle, {label, locale})`
   → Handle mit `update(vehicle)`, `close()`. Genau ein Root; `close` über
   `popup.once("close")`.
3. Tests:
   - Popup zeigt Linie, Richtung, Betreiber, Fahrzeugnummer, Halt.
   - **Keine Abfahrten**: kein `fetch` auf `/api/departures` (Spy), keine
     Listenzeilen im DOM.
   - `update()` mit neuer Position ruft `setLngLat` und behält dasselbe Root
     (Spy auf `createRoot`-Aufrufzahl).
   - Lookup scheitert → Popup rendert ohne Halt-Zeile, ohne Fehlertext.
4. `npm run typecheck && npm run lint && npm test`.

## Stufe 6 — Karte verdrahten

1. `VehicleTrack.tsx` als Client-Insel: Props `{ on, onVehicleClick }`,
   `useVehicles(on)`, `setData` je Antwort, Klick auf `vehicles-dot` →
   `onVehicleClick(id)`.
2. In `MapView.maplibre.tsx`: Quelle/Layer in `addLayers`, Insel unter
   `pointer-events-none` wie die übrigen Overlays; Klickbehandlung VOR dem
   Haltestellen-Zweig in `map.on("click")`, damit ein Fahrzeug nicht als
   „leere Karte" durchfällt.
3. Popup-Nachführung: offene Fahrt in `MapView` merken; in der Antwort aus
   `useVehicles` `update()` rufen bzw. bei fehlender ID schließen.
4. Verifikation: Dev-Server, Fahrzeuge an, zwei Ticks abwarten — Positionen
   wandern, ein offenes Popup wandert mit (Screenshot).

## Stufe 7 — Schalter im Menü

1. `AppShell`: `SettingsMenuState` um `vehicles`/`onVehiclesChange` erweitern,
   Stufe 1 um die Zeile `shell.vehicles`, rechts `shell.vehiclesOn`/`Off`.
2. `TimetableApp`: Zustand + `localStorage` unter `sta-mbk:vehicles`.
3. Tests `src/components/shell/__tests__/AppShell.test.tsx`: Zeile sichtbar,
   Tipp schaltet um, Menü bleibt offen, Text kommt aus dem Katalog (auch `en`).
4. `npm run typecheck && npm run lint && npm test && npm run build`.

## Stufe 8 — Feinschliff und Abschluss

1. `staleTime`/Fehlerzustand prüfen: Feed 10 s blockieren (DevTools
   Request-Blocking), Fahrzeuge bleiben stehen, Popup zeigt „Stand".
2. `npm run test:e2e` (bestehende Specs dürfen nicht rot werden).
3. README: Feature-Absatz, `/api/vehicles` mit Cache-Verhalten.
4. Commits je Stufe, Stil `type(scope): summary` ohne Umlaute im Subject.
5. Deploy separat und nur auf Zuruf: `vercel deploy --prod --yes`.

## Risiken

- **Label-Kollisionen** bei 291 Fahrzeugen auf Stadtzoom: Labels überlappen.
  MapLibre blendet automatisch aus (`text-allow-overlap: false`), Fahrzeuge
  ohne Label bleiben als Punkt sichtbar. Bewusst akzeptiert; bei Bedarf
  `minzoom` für das Label.
- **Symbolbilder** in Canvas erzeugt: bei hoher Gerätepixelzahl unscharf.
  Lösung im Plan: bei `devicePixelRatio` 2 mit doppelter Auflösung zeichnen
  und `pixelRatio` an `addImage` geben.
- **Feed-Vertrag** kann sich ändern (das Feld ist „lite"): Mapper lehnt
  Unbekanntes ab, statt zu raten — fehlende Pflichtfelder lassen das Fahrzeug
  ausfallen, der Rest bleibt sichtbar.
