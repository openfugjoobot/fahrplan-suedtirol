# ADR 0003 — Favourites in localStorage, no accounts

## Context
Accounts would add auth, storage and privacy obligations for a feature that
only needs "my stops and my last searches".

## Decision
Favourites and history stay in `localStorage` under the keys the prototype
already used (`sta-mbk:favorites`, `sta-mbk:history`), so existing users keep
their data across the cutover.

## Consequences
- No server-side profile, no GDPR surface for personal data.
- Data is per device and browser; that limitation is accepted.
- Nachtrag 18.12.: Die Schluessel heissen neutral `fahrplan:*`
  (`src/lib/storageKeys.ts`). Bestehende `sta-mbk:*`-Werte werden beim ersten
  Zugriff automatisch uebernommen und der alte Schluessel entfernt.
- Nachtrag 18.12.: Der Fahrtbegleiter (ADR 0007) speichert eine **aktive
  Fahrt** voruebergehend am Push-Abo — Halte, Zeiten, Linie, Phasenstand,
  keine Position, kein Name. Sie wird nach dem Ziel bzw. spaetestens nach
  24 Stunden geloescht. Das ist kein Konto und kein Profil, aber der einzige
  serverseitige Personenbezug; er ist auf die Dauer der Fahrt begrenzt.
