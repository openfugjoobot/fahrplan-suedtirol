# ADR 0012 — Kartenkacheln selbst gehostet

## Kontext

Die Basemap kam von `api.protomaps.com`: ein Protomaps-Key in
`NEXT_PUBLIC_PROTOMAPS_API_KEY`, im Stil an jede Kachel-URL gehängt, und
`api.protomaps.com` als Pflichteintrag in der CSP. Das funktionierte, hat aber
drei Kosten: ein Key, der gepflegt werden muss; eine Fremddomain, die über die
Erreichbarkeit der Karte entscheidet; und ein Anbieter, dessen Tarif sich
ändern kann, ohne dass wir etwas daran ändern.

Ein Testaufbau mit einem lokalen Kachelserver zeigte: der Protomaps-Basemap
lässt sich als **PMTiles**-Archiv für den eigenen Ausschnitt ausliefern. Das
Archiv braucht keinen Server, nur HTTP-Range-Requests — MapLibre holt sich
Verzeichnis und Kachel selbst.

Gemessen am Protomaps-Basemap vom 22.12.2026 (planetiler, Schema v4.15.2):

| Ausschnitt | Zoom | Größe |
|---|---|---|
| Alpen (9.0–12.6 / 45.3–48.3) | 0–14 | 597 MB |
| Südtirol (10.4–12.5 / 46.4–47.1) | 0–13 | 38 MB |
| Südtirol | 0–14 | **63 MB** |
| Südtirol + Trentino/Innsbruck (9.9–12.7 / 45.7–47.6) | 0–14 | 229 MB |

## Entscheidung

1. **Ein Archiv, eigener Ausschnitt.** `scripts/build-tiles.sh` schneidet
   Südtirol inkl. Brenner (10.4,46.4 – 12.5,47.1) bis Zoom 14. Das ist die
   Zoomstufe, bis zu der die Vorlage zeichnet; der Routenflug endet bei 13,
   der Haltestellen-Fokus liegt bei 16 und wird von MapLibre aus z14
   hochskaliert.
2. **Ausgeliefert wird same-origin.** Die Datei liegt unter
   `public/tiles/alps.pmtiles`; der Stil zeigt auf `pmtiles://<origin>/tiles/…`.
   Damit fällt `api.protomaps.com` aus der CSP, und der Key entfällt
   vollständig (Code, `.env.example`, Vorschau: `apiKey()`, `withKey()`,
   `VITE_PROTOMAPS_API_KEY`).
3. **Nicht im Repo, sondern im Release.** 63 MB als Git-Objekt wachsen bei
   jedem neuen OSM-Stand um die volle Größe in der History (Kacheln sind gzip,
   Delta-Kompression bringt fast nichts). Das Archiv hängt deshalb als
   Release-Asset am Tag `tiles-<OSM-Stand>`; `scripts/fetch-tiles.mjs` holt es
   beim Build (`predev`, `prebuild`, `prebuild:ci`, `pretest:e2e`,
   `prepreview:map`) und prüft **Größe und SHA256**. Ein abgebrochener Download
   bricht den Build ab, statt eine leere Karte auszuliefern.
4. **Vercel trägt das.** Nachgemessen am eigenen Deployment:
   `Range: bytes=0-99` → `206` mit `accept-ranges: bytes` und
   `content-range`. `.pmtiles` ist `application/octet-stream` und steht nicht
   auf Vercels Kompressions-Allowlist — es kommt also kein `Content-Encoding`
   dazwischen, das die Byte-Offsets verschieben würde (genau daran scheitert
   PMTiles auf GitHub Pages). `/tiles/*` bekommt `immutable`, weil der Inhalt
   pro Deployment fest ist.
5. **Attribution bleibt.** Die Daten sind OSM (ODbL), die Zeile
   „Protomaps © OpenStreetMap“ steht unverändert im Stil — jetzt als Konstante
   statt aus den Archiv-Metadaten (`metadata: false` spart eine Anfrage pro
   Karte).

## Folgen

- **Kachelstand ist ein Release.** Ein Refresh heißt: neu schneiden, neues
  Release, Prüfsumme und Größe in `scripts/fetch-tiles.mjs` eintragen. Das
  Archiv selbst altert still — es gibt keinen Hinweis in der App, wenn der
  Stand Monate alt ist. Rhythmus: bei Bedarf, mindestens einmal im Quartal.
- **Der Build braucht Netz.** Ohne Release-Asset kein Build; offline nur mit
  bereits vorhandener `public/tiles/alps.pmtiles` (`fetch:tiles` überspringt
  sie, wenn die Prüfsumme passt).
- **Zoom 15+ ist Overzoom.** Straßen und Gebäude werden im Haltestellen-Fokus
  gröber, Beschriftungen bleiben scharf. Braucht es später mehr Detail, wäre
  ein z15-Nachschnitt für Bozen/Meran/Brixen der Weg (`pmtiles merge`); der
  verlangt disjunkte Gebiete und ist nicht erprobt.
- **Der Ausschnitt ist eine Grenze.** Züge nach Trient, Verona oder Innsbruck
  verlassen ihn; dort bleibt der Untergrund leer. Die breitere Variante kostet
  das Dreifache (229 MB) und wurde bewusst verworfen.
- **Kein Zweitanbieter als Rückfall.** Fällt das Release-Asset weg, bricht der
  Build — sichtbar, aber ohne Karte. Ein stiller Rückfall auf
  `api.protomaps.com` wäre die schlechtere Wahl: er würde den Ausfall
  verstecken und den Key wieder einführen.
- **Satellit bleibt fremd.** `server.arcgisonline.com` liefert weiter die
  Luftbilder; PMTiles hat keine Rasterdaten.
