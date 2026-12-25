# ADR 0005 — Neues Produkt auf Basis von sta-mbk-app (historisch)

> **Status: historisch.** Die Entscheidung beschreibt den Start des Repos
> (Oktober 2026). `fahrplan-suche` ist abgelöst, die Abnahme ist erfolgt. Der
> Text bleibt als Begründung der Schichtung stehen; er ist keine offene
> Aufgabe.

Entscheidung: Das Produkt wird als neues Repo auf Basis von sta-mbk-app gebaut.
Domain-, EFA- und Server-Schicht werden unverändert übernommen; das UI wird neu
geschrieben. fahrplan-suche bleibt bis zur Abnahme live und unverändert.

Begründung: sta-mbk-app hat die klarste Schichtung (domain/efa/server/components),
typisierte APIs und Tests. fahrplan-suche ist funktional reicher, aber als V1
Frontend-seitig nicht weiter ausbaufähig.

Datum: 2026-10-19
