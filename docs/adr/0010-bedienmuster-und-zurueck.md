# ADR 0010 — Bedienmuster: Ebenen, Blätter und Zurück

## Kontext

Die App hat keine Seiten-Navigation im klassischen Sinn: Suchmaske,
Ergebnisliste, Detail, Meldungen, Karte, Fahrtbegleiter und Einstellungen
liegen als Zustände übereinander. Auf Android und im Browser muss die
Zurück-Taste die oberste Ebene schließen, nicht die Auskunft verlassen. Zudem
gibt es verschiebbare Blätter, eine Ring-Suche und Kartenklicks, die dieselbe
Fläche teilen.

## Entscheidung

1. **Ebenen sind logischer Zustand, keine Routen.** Jede offene Ebene bekommt
   einen History-Eintrag mit derselben URL (`pushState` mit `__fpBack`).
   `popstate` schließt die oberste Ebene. Schließen per X oder Escape baut den
   Eintrag mit `history.go(-n)` ab. Kein Reload, kein Query-Parameter: die
   Auskunftsseiten bleiben statisch.
2. **Registriert wird der Zustand, nicht die Fläche.** `useBackLayer(key, offen,
   close)` bekommt einen stabilen, eindeutigen Schlüssel. Mobile und Desktop
   teilen dieselbe Ebene, auch wenn sie anders gerendert wird.
3. **Blattstufen sind keine Ebenen.** `peek`/`full` sind Ziehen, kein Schritt
   zurück. Ebenso wenig die Austrittsanimation (`sheetPraesent`) oder die
   aktive Route auf der Karte (`active`).
4. **Ein Blatt ist eine Fläche, kein zweites Fenster.** Alle Blätter liegen in
   derselben Ebene (`z-30`), es gibt keine zusätzliche Maske. Die Höhe bestimmt
   den Karten-Inset; der Fokus wandert nur bei modalen Blättern hinein und
   beim Schließen zurück.
5. **Die Suchmaske startet zugeklappt**, damit die Karte das erste Bild ist.
   Ein Deep-Link mit Halt oder Verbindung öffnet sie wieder. Das zuletzt
   berührte Feld entscheidet, wohin ein Kartenklick geht.
6. **Der Ring ist eine Bühne der Auskunft**, keine eigene Ansicht: Ziehen oder
   zwei Tipps suchen über dieselbe API und zeichnen den Verlauf auf der Karte.
   Die Vorschlagsliste ist eine flache Relevanzliste ab drei Zeichen; der Stern
   steht neben dem `option`-Knopf, nicht darin.

## Folgen

- Jede neue Ebene braucht einen Eintrag in der Ebenen-Liste in
  `TimetableApp` und einen Test in `back-navigation.spec.ts`.
- Ein neues Blatt erbt Höhe, Fokus und Back-Verhalten; es darf keine eigene
  Maske und keinen höheren z-Index einführen.
- Die Auskunft bleibt statisch installierbar (PWA), weil Ebenen nie die URL
  ändern.
- Die Details stehen in `AGENTS.md` (Kurzkarte) und in
  `src/lib/backStack.ts` / `src/hooks/useBackLayer.ts`.
