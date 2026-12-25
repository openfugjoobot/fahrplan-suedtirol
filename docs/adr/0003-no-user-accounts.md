# ADR 0003 — Favoriten im localStorage, keine Konten

## Kontext

Konten würden Authentifizierung, Speicherung und Datenschutzpflichten für ein
Feature einführen, das nur „meine Halte und meine letzten Suchen“ braucht.

## Entscheidung

Favoriten und Verlauf bleiben im `localStorage`. Die Schlüssel heißen neutral
`fahrplan:*` (`src/lib/storageKeys.ts`); bestehende `sta-mbk:*`-Werte werden
beim ersten Zugriff übernommen und der alte Schlüssel entfernt.

## Folgen

- Kein serverseitiges Profil, keine personenbezogenen Daten für dieses Feature.
- Daten gelten je Gerät und Browser; diese Einschränkung ist akzeptiert.
- Die Schlüssel sind Vertrag mit den Bestandsnutzern und werden nicht ohne
  Migration umbenannt.
- Der Fahrtbegleiter (ADR 0007) speichert eine **aktive Fahrt** vorübergehend am
  Push-Abo: Halte, Zeiten, Linie, Phasenstand — keine Position, kein Name. Sie
  wird nach dem Ziel bzw. spätestens nach 24 Stunden gelöscht. Das ist kein
  Konto und kein Profil, aber der einzige serverseitige Personenbezug; er ist
  auf die Dauer der Fahrt begrenzt.
