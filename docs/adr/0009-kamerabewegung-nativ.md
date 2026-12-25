# ADR 0009 — Kamerabewegungen sind MapLibres Fahrt

## Kontext

Seit 23.12. bedient MapLibre die Karte selbst: Zoom-Knopf, Kompass und
Standort kommen aus `NavigationControl`/`GeolocateControl` (ADR 0008). Für das
*Einpassen* von Verbindungen, Etappen und Haltestellen hatte die App dagegen
eine eigene Kamera (`src/components/map/camera/`): Absichten aller Aufrufer,
eine Entscheidung, eine Bewegung. Der Controller war richtig — die Bewegung
nicht.

Gemeldet am 25.12.: „Ich habe festgestellt, dass das Zoomverhalten der nativen
Knöpfe viel smoother ist als das, was unsere App beim Einpassen macht." Ein
Vergleich in der gebauten Karte (headless, 390 × 500, MapLibre 6.16) zeigte,
dass die beiden Wege nicht nur anders aussahen, sondern an einer Stelle gar
nicht mehr fuhren:

| Bewegung | nach 50 ms | 100 ms | 200 ms | Ende |
|---|---|---|---|---|
| Einpassen z13 → z11 (`maxDuration 950`) | 100 % | 100 % | 100 % | **sofort** |
| Einpassen ohne `maxDuration` | 3 % | 6 % | 15 % | ~713 ms |
| Standort-Knopf (`flyTo`-Vorgaben) | 3 % | 10 % | 27 % | ~531 ms |
| eigene `easeTo` 400 ms (Ease-in-out) | 1 % | 7 % | 56 % | ~390 ms |
| Zoom-Knopf (`easeTo`, Vorgaben) | 14 % | 36 % | 68 % | ~482 ms |

Drei Ursachen:

1. **`maxDuration` ist kein Deckel.** MapLibre setzt in `flyTo` bei
   `duration > maxDuration` die Dauer auf **0**. Weite Verbindungen sprangen
   also direkt ans Ziel — genau die Fahrten, für die die Fahrt gedacht war.
2. **Eigene Ease-in-out-Kurve.** MapLibres Vorgabe `bezier(.25,.1,.25,1)` ist
   eine Ease-out-Kurve: sofort los, weich landen. Die eigene Kurve legte in den
   ersten 100 ms 7 % der Strecke zurück und die Hälfte im Fenster 100–200 ms —
   das liest sich als „hängt, dann ruckt".
3. **Eigene Dauer** (240–640 ms, nach Strecke). Der native Weg rechnet die
   Dauer aus Strecke und Zoomunterschied.

## Entscheidung

1. **Es gibt genau eine Bewegung: `map.flyTo` mit MapLibres Vorgaben**
   (`curve 1.42`, `speed 1.2`), angewendet in `camera/apply.ts`. Die Zahlen
   stehen explizit da, damit ein MapLibre-Update die Fahrt nicht unbemerkt
   ändert; `easing`, `duration`, `maxDuration` und `essential` werden nicht
   gesetzt.
2. **Die Entscheidungsschicht kennt nur noch „nichts" oder „Fahrt"**
   (`camera/decision.ts`). Die Produktregeln bleiben unverändert: nicht
   grundlos herauszoomen, Deckel 13 für die Route und 16 für die Etappe,
   Toleranzen gegen Zucken, Sichtbarkeit im freigehaltenen Streifen, 24 px
   Rand.
3. **Der Controller wartet nicht mehr** auf stabile Layout-Ränder (früher
   120–300 ms). Er fasst Absichten desselben Ticks zusammen und fährt im
   nächsten Tick. Ändern sich die Ränder danach, greift die Nachzieh-Regel —
   aber **erst, wenn die laufende Fahrt steht**: sie rechnet mit der
   Zwischenstellung sonst falsch (siehe unten) und darf notfalls gerade so
   weit herauszoomen, wie der neue Rand es verlangt.
4. **Alle Wege fahren gleich**: Fokus, Route, Etappe, Fahrspur, Fahrzeug-Fokus,
   Fahrzeug-Folgen (`VehicleOverlay`) und die Kartenvorschau der Landing Page
   (`MapPreview`, vorher `fitBounds` mit Dauer 0).
5. **„Bewegung reduzieren" macht MapLibre.** Ohne `essential` beachtet
   `flyTo` die Systemeinstellung selbst und springt dann ans Ziel; die eigene
   Prüfung in der Kamera entfällt.

## Folgen

- Kein Sprung mehr, kein Nachruckeln: die Kamera verhält sich wie der
  Standort-Knopf, den der Nutzer als Maßstab genannt hat.
- Weite Fahrten dauern jetzt ~1–3 s statt 0 ms. `FLIGHT_SPEED` steht auf 1.8
  statt MapLibres 1.2 (Wunsch 25.12.: „etwas schneller", gemessen Bozen–Meran
  rund 1,9 s statt 3,3 s); wer es noch
  schneller will, dreht diese Zahl, **nicht** `maxDuration` zurück.
- Ein Layoutwechsel kann die Fahrt mit den alten Rändern starten; das
  Nachziehen korrigiert es nach dem Landen. Das ist der Preis für den
  sofortigen Start und bewusst so entschieden.
- **Nachziehen nie während einer Fahrt** (gemeldet 25.12., zweite Runde): Die
  Nachzieh-Regel lief 40 ms nach dem Start, sah die Zwischenstellung der
  Fahrt — bei einem Zoomunterschied liegt die *unter* Start- und Zielstufe —
  und schrieb sie fest. Neumarkt–Melag landete so bei z16 in der Ortsmitte
  statt bei z8.7 mit der ganzen Verbindung. Seitdem pollt der Controller,
  bis `isMoving()` false ist, und entscheidet dann mit der Endstellung;
  `cameraController.test.ts` hält beide Fälle fest.
- `cameraDecision`/`cameraController` prüfen nur noch das Ziel. Dass die
  Bewegung wirklich animiert, hält `e2e/map-camera.spec.ts` fest (Frames
  zählen, größten Einzelframe-Sprung begrenzen) und
  `camera/__tests__/applyCameraMove.test.ts` (Optionsobjekt ohne
  `maxDuration`/`easing`/`essential`).
