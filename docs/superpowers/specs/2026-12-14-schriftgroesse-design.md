# Schriftgröße (Klein / Normal / Groß) — Design

## Absicht

Lesbarkeit der Fahrplanauskunft auf dem Telefon anpassen. Wer Mühe hat, die
Schrift zu lesen, stellt sie größer; wer mehr Inhalt aufs Bild will, kleiner.
Die Einstellung gilt für die **ganze** Auskunft, nicht für einzelne Bereiche.

## Warum jetzt

Rückmeldung (14.12.): „Ich möchte in den Einstellungen die Schriftgröße
zwischen klein, normal, groß einstellen können. Dabei sollen sämtliche Texte
der Fahrplan-App entsprechend angepasst werden."

## Ansätze

- **A — ganze Oberfläche skaliert (gewählt).** Ein Wert am Wurzelelement
  (`html { font-size }`). Alle Textgrößen sind rem-basiert, also wachsen sie
  mit; Abstände und Höhen (ebenfalls rem) wachsen mit. Wirkt wie ein sanfter
  Zoom. Vorteil: nichts läuft über oder wird abgeschnitten, die Proportionen
  bleiben. Preis: Buttons, Blätter und Kartenbedienung werden mit größer.
- **B — nur die Schrift skaliert.** Nur die Textgrößen ändern sich, Layout und
  Abstände bleiben. Sparsamer, aber bei „groß" läuft Text in engen Zeilen
  (Abzeichen, Pills, feste Zeilenhöhen) über oder wird abgeschnitten. Verworfen.

## Entscheidung

Ansatz A. Stufen: **Klein 100 %** (16 px Wurzel), **Normal 112,5 %** (18 px),
**Groß 125 %** (20 px).

Angepasst am 16.12.: Die erste Staffel (87,5 / 100 / 112,5 %) war zu klein —
„was jetzt normal ist, sollte klein sein". Die Skala rückt damit eine Stufe
hoch; „Normal" ist weiterhin die Voreinstellung, wächst aber auf 18 px.

## Wie (entschieden)

- **Anwendung:** `data-text-size` am `<html>`; CSS setzt daraus die
  Wurzel-Schriftgröße (100 / 112,5 / 125 %).
- **Vor dem ersten Bild:** ein Inline-Boot-Skript im Kopf setzt die gespeicherte
  Stufe, wie beim Theme — sonst springt die Schrift beim Laden.
- **Merken:** `sta-mbk:text-size` (`small` | `normal` | `large`; Default
  `normal`). Neue Einstellung, deshalb unter `sta-mbk:*`; das Theme bleibt aus
  Bestandsgründen `fahrplan-theme`.
- **UI:** neuer Abschnitt **„Schriftgröße"** im Einstellungsmenü, direkt unter
  „Darstellung", mit drei Optionen und Haken (Muster wie Theme/Karte). Ein Tipp
  wählt und schließt das Menü.
- **Übersetzungen:** neue Schlüssel für de/it/en.

## Dem Bau überlassen

- Genaue Formulierungen der drei Stufen je Sprache.
- Symbol des Menüeintrags (aus dem vorhandenen Satz; kein neues Icon).
- Ob die 404-Seite die Stufe ebenfalls anwendet (sie rendert im Browser und
  wendet das Theme schon selbst an).

## Nicht-Ziele

- Keine getrennten Stufen je Bereich (Liste, Detail, Meldungen).
- Kartenbeschriftungen (WebGL, px im Kartenstil) skalieren nicht mit — nur die
  App-Oberfläche.
- Keine Änderung der Standardgröße: ohne Wahl bleibt es bei Normal.
