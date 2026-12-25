# ADR 0004 — Pünktlichkeit als diskriminierte Union

## Kontext

Der Prototyp leitete „verspätet“ aus einem booleschen Unterschied zwischen
Plan- und Echtzeit ab. Wenn EFA keine Echtzeit lieferte, behauptete die UI
trotzdem „pünktlich“. Abfahrtsdaten führen ihre Echtzeit zusätzlich in einem
Nachbarfeld (`realDateTime`), das der Prototyp nie las.

## Entscheidung

Pünktlichkeit ist `{ kind: "known"; delayMin } | { kind: "unknown" }`.
`derivePunctuality` liest zuerst `controlled.delayMinutes`, dann die
Zeitdifferenz mit Mitternachts-Rollover. Komponenten nehmen die Union entgegen;
„pünktlich“ für unbekannte Daten typprüft nicht.

## Folgen

- Der Ehrlichkeitsfehler kann nicht ohne Typfehler zurückkommen.
- Fixtures belegen die Fälle: Echtzeit vorhanden, fehlend, Ausfall.
- Dieselbe Regel gilt in Liste, Detail, Abfahrten und Fahrtbegleiter.
