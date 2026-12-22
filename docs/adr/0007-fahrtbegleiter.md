# ADR 0007 — Fahrtbegleiter mit flüchtigem Fahrtzustand

## Kontext

Gewünscht ist ein Begleiter, der eine Fahrt dauerhaft verfolgt und meldet, wann
man einsteigt, umsteigt, aussteigt oder ankommt — und der Störungen auf genau
dieser Fahrt meldet. Das ist mehr als eine einmalige Verbindungssuche: Der
Zustand muss über Minuten bis Stunden mitlaufen.

Die Bausteine sind vorhanden: EFA liefert zu einer Fahrtkennung den kompletten
Verlauf mit Echtzeit je Halt (`XML_STOPSEQCOORD_REQUEST`, `TripRun`), SIRI-VM
liefert Fahrzeugpositionen, und Web Push mit VAPID, Service Worker und Cron
existiert seit dem Meldungs-Push.

Zwei Grenzen sind technisch gesetzt:

1. Eine PWA hat im Hintergrund keine zuverlässige Ortung. Ein automatisches
   „ich bin eingestiegen" gibt es bei geschlossener App nicht.
2. Der bestehende Push-Cron läuft alle 10 Minuten. Für „nächster Halt" ist das
   zu grob.

ADR 0003 verbietet Konten und serverseitige Profile. Ein Begleiter, der bei
geschlossenem Browser meldet, braucht aber serverseitigen Zustand.

## Entscheidung

1. **Fußwege sind Etappen.** Sie haben Start, Ziel, Zielhaltestelle und
   Umstiegszeit, aber keinen `tripKey` und keine Echtzeit. Angekündigt werden
   sie aus den Planzeiten (Vorlauf vor dem Losgehen), ausgewertet im selben
   Reducer; der Server ruft für sie keinen EFA-Verlauf ab.
2. **Der Kern ist ein reiner Zustandsautomat** (`src/domain/companion.ts`).
   Eingang: Plan (Etappen mit Linie, Halten, Zeiten, `tripKey`) und Beobachtung
   (Halte mit Echtzeit, optional eigene Position, Meldungen). Ausgang: neuer
   Zustand plus Ereignisse mit stabilem Schlüssel. Keine Uhr, kein Netz, kein
   React — damit ist die Logik mit Fixtures testbar.
3. **Ortung nur im Browser, nur bei sichtbarer Seite.** `watchPosition` liefert
   eine grobe Position; der Reducer erkennt den Einstieg an der Geofence des
   Einstiegshalts (mit Hysterese) und den Ausstieg am Zielhalt. Die Position
   wird weder gespeichert noch an den Server geschickt. Jeder Fix geht sofort
   durch den Reducer (`positionOnly`, nur Geofence-Wechsel); der genaue 5-s-Takt
   läuft schon vor dem Einstieg, damit „Startpunkt verlassen" nicht zwischen
   zwei langsamen Auswertungen verloren geht.
   Nachtrag 22.12.: Die Ankunft zählt auch beim **Erreichen** des Zielhalts —
   wer dort stehen bleibt, ist angekommen, statt auf die Planzeit zu warten
   (Verweilzeit `arriveDwellMs`, damit ein einzelner Fix im Vorbeifahren die
   Etappe nicht abschließt). Das Wissen „wir waren im Fangradius" hält
   Auswertungen ohne Fix aus; es liegt wie die Verweilzeit nur im Gerät.
4. **Manuelle Korrektur ist gleichwertig.** „Bin eingestiegen", „Bin
   ausgestiegen", „Noch nicht eingestiegen" setzen die Phase direkt; der
   Fahrgast weiß es besser als jede Heuristik.
5. **Hintergrund über den Server, mit flüchtigem Zustand am Push-Abo.** Der
   Client meldet die Fahrt an (`POST /api/companion`); der Server hält je Abo
   höchstens eine Fahrt in einem **eigenen** Store (nicht im Meldungs-Store,
   damit sich die beiden Cron-Läufe nicht überschreiben). Gespeichert werden
   nur Halte, Zeiten, Linien, Phasenstand und bereits gemeldete Ereignisse —
   kein Name, keine Position, keine Historie.
6. **Zwei Taktgeber.** Der 10-Minuten-Workflow ruft den Begleiter mit auf; ein
   Host-Cron (`scripts/companion-watch.sh`) ruft ihn jede Minute. Beide sind
   idempotent: Ereignisse haben stabile Schlüssel, Push-Nachrichten denselben
   `tag`.
7. **Löschung.** Nach `done`/`cancelled` bleibt der Eintrag 15 Minuten stehen,
   danach und spätestens nach 24 Stunden wird er entfernt. `DELETE
   /api/companion` löscht sofort.

## Konsequenzen

- **Kein Konto, kein Profil.** Der Zustand hängt am Push-Abo (SHA-256 des
  Endpunkts), nicht an einer Person. Das ist eine bewusste, eng begrenzte
  Ausnahme von ADR 0003 und dort als Nachtrag vermerkt.
- **Bei geschlossener App ist der Begleiter planbasiert.** Der Server nimmt
  den Einstieg nach der Abfahrt an. Wer die Fahrt verpasst, bekommt ohne
  geöffnete App keine „verpasst"-Meldung; die Ortung dafür gibt es nur im
  Browser.
- **iOS:** Web Push funktioniert nur in der installierten PWA, und
  `watchPosition` pausiert im Hintergrund. Dort ist der Server der einzige
  Kanal.
- **Keine automatische Neuplanung.** Reißt die Fahrt ab, sagt der Begleiter es
  und verweist auf eine spätere Verbindung; neu planen muss der Fahrgast.
- **Kosten:** Ein Aufruf je Minute bleibt in Vercel Hobby (rund 43 000
  Aufrufe im Monat). Jede aktive Fahrt kostet einen EFA-Verlauf und, solange
  sie noch nicht fährt, eine Abfahrtsliste.
- **SIRI-Refs werden nicht verknüpft.** Die Halt-Refs des Fahrzeugfeeds
  (`it:apb:ScheduledStopPoint:…`) und die EFA-Haltestellen-IDs (`66000468`)
  sind zwei Namensräume. Der Begleiter nutzt ausschließlich EFA-Verlauf,
  Abfahrten und Geometrie.
