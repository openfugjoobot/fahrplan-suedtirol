# ADR 0013 — Dieses Repo ist die Web-Referenz, die App hat ihr eigenes Repo

## Kontext

Am 29.12. wurde in diesem Repository mit einem nativen Android-Prototyp
begonnen: ein Gradle-Projekt unter `android/`, eine Komponentenmatrix über
jeder Web-Komponente, ein OpenAPI-Vertrag mit Beispielfixtures, ein
Synchronisationsskript für die Kotlin-Testressourcen, ein eigener CI-Workflow
und zwei Specs samt Plänen unter `docs/superpowers/`. Nach einem halben Tag
stand der vertikale Slice.

Am selben Tag fiel die Entscheidung, die App in einem **frischen Repository**
neu aufzusetzen. Ein zweiter Sprachbaum, ein zweiter Testlauf und ein
Vertragsspiegel im Web-Repo wären dann doppelte Pflege: das Web-Repo müsste
Android-Dateien aktuell halten, das App-Repo die Beispieldaten. Beide Seiten
würden einander hinterherlaufen.

## Entscheidung

Dieses Repository ist die **Web-Referenz**: Next.js-App, Design-System,
Domain-Regeln und die EFA-Anbindung. Es enthält keinen nativen Code.

- `android/`, der CI-Workflow, die Komponentenmatrix, `docs/testing-android.md`
  und die Android-Specs/Pläne sind entfernt.
- `contracts/` mit `openapi.yaml` und den Beispielfixtures ist entfernt. Den
  Wächter `openapi.test.ts`, den Fixture-Snapshot-Test und das
  Sync-Skript gibt es nicht mehr.
- E2E-Tests und Design-Sheet beziehen ihre Daten aus den EFA-Rohantworten unter
  `src/efa/__fixtures__/` und den echten Mappern; die Retry-Antwort der
  Suchspecs steht als kleine typisierte Konstante in `e2e/helpers/app.ts`.
- Wo die App liegt, ihre Sprache, ihre Tests und ihr Vertrag entscheidet das
  App-Repo. Die Web-API bleibt die Schnittstelle; ihre Form steht in den Zod-
  Schemata der Route Handler und in `src/domain/`.

## Folgen

- Das Web-Repo bleibt in einer Sprache prüfbar: `typecheck`, `lint`, `test`,
  `build`, `design:check`.
- Es gibt keinen zweiten Stand von Tokens, Texten oder Beispieldaten, der
  auseinanderlaufen kann.
- Wer die App baut, liest die API aus `src/app/api/**` und `src/domain/**` und
  hält den Vertrag im App-Repo. Ein neuer Vertragsspiegel hier wäre eine
  Rückkehr zu dieser Entscheidung und braucht ein neues ADR.
- Die entfernten Android-Dokumente liegen in der Git-Historie (Commits
  `db93fda` bis `a859805`, Specs `664974d`, `675a0a5`); für die Übernahme ins
  App-Repo sind sie von dort zu holen, nicht hier zu pflegen.
