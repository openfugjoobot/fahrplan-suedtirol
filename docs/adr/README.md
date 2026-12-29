# Architekturentscheidungen (ADR)

Ein ADR hält eine Entscheidung und ihre Folgen fest. Es wird nicht umgeschrieben,
wenn sich die Welt ändert: dann kommt ein neues ADR dazu oder der Status wird
auf „historisch“ gesetzt.

| ADR | Entscheidung | Status |
|---|---|---|
| [0001](0001-nextjs-app-router.md) | Next.js 15 mit App Router | angenommen |
| [0002](0002-sqlite-cache.md) | SQLite-TTL-Cache statt In-Memory-Map | angenommen |
| [0003](0003-no-user-accounts.md) | Favoriten im localStorage, keine Konten | angenommen |
| [0004](0004-punctuality-model.md) | Pünktlichkeit als diskriminierte Union | angenommen |
| [0005](0005-neues-produkt-auf-sta-mbk-basis.md) | Neues Produkt auf Basis von sta-mbk-app | **historisch** |
| [0006](0006-ortsnamen-aus-efa.md) | Ortsnamen ausschließlich aus EFA | angenommen |
| [0007](0007-fahrtbegleiter.md) | Fahrtbegleiter mit flüchtigem Fahrtzustand | angenommen |
| [0008](0008-native-kartenbedienung.md) | Kartenbedienung bleibt MapLibre | angenommen |
| [0009](0009-kamerabewegung-nativ.md) | Kamerabewegungen sind MapLibres Fahrt | angenommen |
| [0010](0010-bedienmuster-und-zurueck.md) | Ebenen, Blätter und Zurück-Taste | angenommen |
| [0011](0011-nutzungsstatistik.md) | Nutzungsstatistik: anonym, aggregiert, ohne Rohdaten | angenommen |
| [0012](0012-kartenkacheln-selbst-gehostet.md) | Kartenkacheln selbst gehostet (PMTiles) | angenommen |
| [0013](0013-web-referenz-und-eigenes-app-repo.md) | Web-Referenz hier, App in eigenem Repo | angenommen |

## Regeln für neue ADRs

- Eine Entscheidung pro Datei, fortlaufend nummeriert.
- Abschnitte: Kontext, Entscheidung, Folgen.
- Deutsch; Codebezeichner und Pfade bleiben, wie sie sind.
- Wenn eine Entscheidung ersetzt wird: altes ADR auf „historisch“ setzen und
  im neuen ADR darauf verweisen.
