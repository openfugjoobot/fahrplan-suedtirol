# Gemeinsame Quellen

Hier liegen die Dinge, die Web, Android und iOS gemeinsam haben. Sie werden
**einmal** gepflegt und in die Plattformen erzeugt.

```text
shared/
  design/tokens.json       Farben, Maße, Schrift, Bewegung
  content/de.json          Texte Deutsch
  content/it.json          Texte Italienisch
  content/en.json          Texte Englisch
  content/native/*.json    Zusätzliche Texte, die nur die native App braucht
  fixtures/*.json          Vertrags-Fixtures: die API-Antwort, wie der native Client sie sieht
```

## Stand der Parität

`features/parity.yaml` ist **vorerst entfernt** (Dezember 2026). Sie beschrieb
den Funktionsstand je Fläche für Web, Android und iOS — also eine App, die
gerade neu aufgesetzt wird. Als Vertrag taugte sie damit nicht mehr, als
Anforderungsliste wäre sie veraltet.

Wenn die neue native App steht, entsteht die Datei neu — dann aus dem, was
wirklich gebaut ist, nicht aus dem, was einmal geplant war. Die API-Seite des
Vertrags steht inzwischen maschinenlesbar in `contracts/openapi.yaml`.

## Regeln

- **Nicht doppelt pflegen.** Änderungen an Tokens oder Texten passieren hier,
  nicht in `src/styles/tokens.css`, `src/i18n/messages/*.ts`, Compose oder
  SwiftUI.
- **Erzeugte Dateien nicht von Hand ändern.** Generatoren schreiben
  CSS-Variablen, Compose-Theme, SwiftUI-Theme und Android-Strings.
- **Schlüssel sind stabil.** `search.from` bleibt `search.from`; der Text
  ändert sich, der Schlüssel nicht.
- **Platzhalter** stehen in geschweiften Klammern: `in {min} min`.
- **Ortsnamen** gehören nicht hierher. Sie kommen aus EFA.
- **Keine Geheimnisse.** Keine Keys, Tokens oder Zugangsdaten.
- **Fixtures sind Antworten, keine Wünsche.** `fixtures/` enthält, was die API
  aus den EFA-Fixtures wirklich liefert (`npx vitest run -u
  src/efa/__tests__/contractFixtures.test.ts`). Android prüft seine Mapper
  gegen dieselben Dateien.

## Stand

Die Dateien sind aus den bestehenden Web-Quellen extrahiert:

- `design/tokens.json` aus `src/styles/tokens.css`
- `content/*.json` aus `src/i18n/messages/{de,it,en}.ts`
- `content/native/*.json` für Oberflächentexte, die es nur in der App gibt

Die Web-App liest noch die alten Dateien. Der nächste Schritt stellt sie auf
die JSON-Quellen um und erzeugt daraus `tokens.css` und die i18n-Kataloge.
Bis dahin ist dies die verbindliche Zielstruktur, keine bereits verdrahtete
Quelle.

## Prüfen

- Alle drei Sprachkataloge müssen dieselben Schlüssel haben.
- **`content/*.json` und `src/i18n/messages/*.ts` müssen deckungsgleich sein**
  (Schlüssel und Werte), solange es keinen Generator gibt. Das erzwingt
  `src/i18n/__tests__/contentParity.test.ts` — der Test lädt den TS-Katalog und
  vergleicht ihn mit der JSON. Fällt er, wurde nur eine Seite geändert.
- **`design/tokens.json` und `src/styles/tokens.css` müssen deckungsgleich
  sein.** `light` enthält alle Variablen aus `:root`, `dark` nur die, die
  `[data-theme="dark"]` überschreibt. Das erzwingt
  `src/styles/__tests__/tokensParity.test.ts`. Fällt er, steht ein Kontrast-Fix
  in der CSS und nicht in der JSON — die native App baute dann ein anderes
  Bild als das Web.
- Jeder Wert muss ein String sein.
- Tokens dürfen keine Farb-Literale in Komponenten erzwingen; die Plattformen
  lesen nur die erzeugten Namen.

## Erzeugen

Die Generatoren entstehen im Native-Repo und im Web-Repo. Vorgesehen:

```text
shared/design/tokens.json
  -> src/styles/tokens.generated.css      (Web)
  -> ui/theme/GeneratedTokens.kt          (Android)
  -> Theme.generated.swift                (iOS)

shared/content/*.json
  -> src/i18n/generated/*.ts              (Web)
  -> app/src/main/res/values*/strings.xml (Android)
  -> Localizable.strings                  (iOS)
```

Bis die Generatoren stehen, werden die bestehenden Dateien nicht verändert.
