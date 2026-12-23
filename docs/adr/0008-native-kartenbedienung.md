# ADR 0008 — Kartenbedienung bleibt MapLibre

## Kontext

Zoom, Kompass und Standort braucht jede Karte. MapLibre bringt sie mit
(`NavigationControl`, `GeolocateControl`), die Landing Page und die
Stil-Vorschau benutzen sie auch. In der Auskunft wurde dagegen am 19.12. eine
eigene Knopfreihe in `AppShell` gebaut: ein Aufklapp-Schalter, Zoom +/−, ein
Knopf, der durch „Norden oben" / „Kurs folgen" / „frei drehen" schaltete, und
ein eigenes Fadenkreuz für den Standort.

Die Gründe von damals waren eng an den Aufbau gebunden: die Reihe musste mobil
mit dem unteren Blatt verschwinden, auf dem Desktop immer unten rechts stehen
und mit den Insets der Kamera zusammenarbeiten. Mit den MapLibre-Controls im
Container ging das scheinbar nicht.

Der Preis war hoch: drei Zustände samt Rotationssperre, eine Nadel, die per
`rotateend` nachgeführt werden musste, vier Test-IDs in Unit- und E2E-Tests,
und eine Reihe ohne Namen, die aus dem Accessibility-Baum genommen werden
musste (Wunsch 21.12.), weil der Fokus sonst auf namenlosen Zielen landete. Am
22.12. kam der dritte Modus dazu, weil die Sperre keinen Ausweg anbot.

Am 23.12. die Vorgabe: „Ich möchte native MapLibre/Protomaps-Kartenbedienung,
nicht die von uns nachgebaute." Auf Nachfrage: komplette native Leiste, der
Gerätekurs-Modus entfällt.

## Entscheidung

1. **`NavigationControl` und `GeolocateControl` ersetzen die eigene Reihe.**
   Beide unten rechts über der Attribution, angebunden in
   `src/components/map/hooks/useMapControls.ts`. Der Aufklapp-Schalter entfällt.
2. **Der Gerätekurs-Modus entfällt ersatzlos.** Die Karte dreht frei; der
   Kompass ist der Rückweg nach Norden. Der Kompass des Fahrtbegleiters
   (`CompanionCompass`) bleibt, weil er eine andere Frage beantwortet („wo liegt
   der Zielhalt"), und nimmt ohne Gerätekurs die Kartenausrichtung
   (`useMapBearing`).
3. **Die Kamera fährt das Control** — bewusst nativ: der Standort-Knopf
   zentriert auf die Position und lässt den Zoom, wie er ist. Die frühere
   eigene Zentrierung (`LOCATION_FOCUS_ZOOM`, Insets) entfällt für diesen Weg.
4. **Der Punkt bleibt unserer.** `showUserLocation: false`: der Standort-Marker
   kommt aus `useMapUserLocation` und hängt auch am Fahrtbegleiter. Der Fix des
   Controls geht über `onLocateFix` an `useGeolocation` (`rememberFix`), Fehler
   über `onLocateError` an den Fehlerzustand der Maske.
5. **Beschriftung über `MapOptions.locale`** (`mapLocale.ts`). MapLibre liest
   die Tabelle nur im Konstruktor und beschriftet den Standort-Knopf erst
   asynchron nach; nachträgliches Setzen von `title` wird überschrieben.
6. **Die Knöpfe bleiben im Accessibility-Baum.** `mapA11y` versteckt nur noch
   Maßstab und Attribution. Die Karte bleibt im DOM hinter dem Inhalt, damit die
   Tastatur nicht zuerst durch die Kartenknöpfe läuft.

## Folgen

- Weniger Code: `mapViewMode.ts`, `useMapOrientation` und die eigene Reihe in
  `AppShell` sind weg. Vier i18n-Schlüssel entfallen, die vier übrigen
  (`map.zoomIn`, `map.zoomOut`, `map.north`, `map.locate`) beschriften jetzt die
  nativen Knöpfe.
- Die Kartenknöpfe sind echte Tab-Ziele — eine Verbesserung gegenüber der
  versteckten Reihe, aber eine neue Station in der Fokusreihenfolge.
- Mobil weichen die Knöpfe weiterhin dem Blatt (`data-sheet` +
  `maplibre-popup.css`). Das ist die einzige Stelle, an der wir noch in die
  Controls eingreifen.
- Der Lade-Kreisel am Standort-Knopf entfällt (MapLibre zeigt ihn nur im
  Tracking-Modus); bewusst ohne Ersatz (Entscheidung 23.12.).
- „Standort nicht ermittelbar" erscheint beim gesperrten Knopf auf Englisch
  („Location not available", MapLibres Vorgabe). Ein eigener Text in allen drei
  Katalogen wäre eine Produktentscheidung — offen.
- Bei einem MapLibre-Update prüfen: `MapOptions.locale` (öffentlich) und die
  Einfüge-Reihenfolge bei `bottom`-Positionen (neue Controls kommen nach vorn).
