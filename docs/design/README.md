# Design-System-Handbuch

`design-sheet.pdf` — 29 A4-Seiten: Grundlagen, Module, Datenfluss, vier
Praxis-Flows, Regeln und Index. Englisch, weil das Blatt eine Referenz für
Design und Review ist, nicht App-Text.

**Das PDF ist generiert, nie getippt.**

```bash
npm run design:check             # Katalog, Exporte, Screenshots, Vite-Build (ohne PDF)
npm run design:sheet             # schreibt docs/design/design-sheet.pdf
npm run design:sheet -- --shots  # zusätzlich Seiten-PNGs nach /tmp/opencode/design-sheet
```

## Android-Komponentenmatrix

`android-component-map.json` ordnet **jede** produktive Datei unter
`src/components/**/*.tsx` (ohne `__tests__`) ihrem nativen Gegenstück zu:
Aufgabe und Verwendungsort, Zustände, Verhalten, Compose-Gegenstück,
individueller Anteil, Kategorie, Web-Entscheidung, spätere Phase,
responsive Regel und Textgrenzen, Accessibility und Testnachweis. Landing- und
PWA-Komponenten stehen ausdrücklich als `not-applicable` darin — sie fehlen
nicht, sie haben nur kein natives Gegenstück.

`android-component-map.md` ist ausschließlich aus dem JSON generiert. Nicht
von Hand bearbeiten.

```bash
npm run render:android-map   # JSON -> Markdown
npm run check:android-map    # Abdeckung, Enums, Markdown-Abgleich
node --test scripts/__tests__/check-android-component-map.test.mjs
```

Der Wächter meldet `missing:<datei>` (Produktionsdatei ohne Zeile),
`stale:<datei>` (Zeile ohne Datei), `duplicate:<datei>`, ungültige Enums,
unvollständige oder leere Felder und `markdown-drift`, wenn JSON und Markdown
auseinanderlaufen. Eine neue produktive TSX braucht deshalb im selben Commit
eine Matrixzeile. `lib/catalog.json` bleibt die Quelle des Design-Sheets; die
Matrix ist die vollständige Bestandsaufnahme und nutzt den Katalog nur als
Querverweis.

## Aufbau

| Teil | Seiten | Inhalt |
|---|---|---|
| Grundlagen | 1–9 | Cover mit Inhaltsverzeichnis, Farbe, Typografie, Form, Bewegung, Icons |
| Module | 10–22 | Shell, Sheets, Suchfeld, Suchmaske, Ergebniszeile, Liste, Detail, Abfahrten, Meldungen, Karte, Fahrtbegleiter, Tarife/Fahrtenbuch, PWA, Datenfluss |
| Praxis | 23–27 | Verbindung suchen, Verspätung/Anschluss, Ausfall/Meldung, Dark Mode/große Schrift |
| Referenz | 28–29 | Regeln/Barrierefreiheit, Modul-/Token-/ADR-Index und Checkliste |

Die Ebenen sind bewusst getrennt: Grundlagen zeigen Werte, Module zeigen
Bausteine mit Anatomie, Zuständen und Regeln, Praxis zeigt den Zusammenhang.
Ein Modul steht nur dann im Index, wenn es auf einer Seite vorkommt.

## Woher die Inhalte kommen

- **Werte:** `src/styles/tokens.css` wird beim Build gelesen (`lib/tokens.ts`).
  Farben, Radien, Schatten, Dauern und Kontraste sind berechnet, nicht getippt.
- **Module:** echte Komponenten aus `src/components` (`lib/catalog.json`).
  `render.mjs` prüft vor dem PDF, ob Datei und Export existieren.
- **Daten:** `contracts/fixtures/connections.ok.json` und `departures.ok.json`;
  `trip.vinschgau.json` und `dm.cancelled.json` laufen durch die echten Mapper.
  Randfälle (zwei Umstiege, Fußweg, Ausfall, langer Name) stehen als
  „example data“ in `lib/examples.ts`.
- **Screenshots:** `public/landing/mockups` — die ausgelieferte App, kein
  Mock-up. Erzeugt mit `scripts/capture-landing-v2.mjs` und
  `scripts/build-phone-mockups-v2.mjs` (siehe README).
- **Texte:** Erklärtext Englisch, App-Specimens Deutsch (Primärsprache). Die
  Sprachvergleichsseite zeigt de/it/en.

## Prüfungen

- `lib/catalog.json` ist die einzige Modulquelle. Jeder `live`-Eintrag muss als
  Datei existieren und den genannten Export haben; jeder Screenshot muss unter
  `public/landing/mockups/<name>.webp` liegen.
- `lib/pages.ts` ist die einzige Seitenquelle. Die Seitennummern im
  Inhaltsverzeichnis und in den Fußzeilen kommen aus dem Array; `render.mjs`
  vergleicht die gerenderte Seitenzahl mit der Liste.
- Das Cover nennt Commit und Datum des Builds (`git rev-parse --short HEAD`).
- Der Render prüft, ob eine Seite in die Fußzeile läuft, und bricht bei
  Katalogfehlern ab.

## Bekannte Punkte

- Der `InputField`-Fehlerrand war bis 25.12. unsichtbar: zwei
  `border-color`-Klassen, von denen die Linienfarbe gewann. Der Rand steht
  jetzt als Inline-Farbe, `aria-invalid` bleibt gesetzt; ein Test hält es fest.
- Die Screenshots sind statisch. Nach einer UI-Änderung müssen sie mit den
  Landing-Skripten neu erzeugt und das PDF im selben Commit gebaut werden.
- Das Blatt ist auf A4-Portrait ausgelegt. Eine Bildschirm-/HTML-Ausgabe gibt
  es bewusst nicht; die PNGs aus `--shots` reichen für Slides.
