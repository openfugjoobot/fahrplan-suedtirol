#!/usr/bin/env bash
# Uebernimmt das Kartenarchiv in die App.
#
# Es wird nicht mehr geschnitten. Das vollstaendige Protomaps-Alpenarchiv
# (bbox 9.0,45.3 - 12.6,48.3, Zoom 0-14, ~570 MB) deckt Suedtirol, Trento,
# Verona, Mailand, Brescia, Muenchen und Innsbruck ab. Jeder Zuschnitt hat
# eine Kante, und jede bisherige Kante lag dort, wo Zuege hinfahren: erst
# suedlich von Bozen (Neumarkt/Salurn), dann Trento/Innsbruck, dann
# Verona/Muenchen. Ein Schnitt spart nur Platz in einem Build-Artefakt —
# Bandbreite spart er nicht, weil der Browser per Range nur die sichtbaren
# Kacheln holt.
#
# Die Datei gehoert NICHT ins Repo (~570 MB, jeder OSM-Stand wuerde die
# History um die volle Groesse wachsen lassen). Nach dem Kopieren:
#   1. `gh release create tiles-<Datum>-alpen <datei> --title … --notes …` —
#      Release und Asset in EINEM Aufruf. Wird erst das Release und danach das
#      Asset hochgeladen, cached GitHubs CDN die 404 auf dem Pfad und der
#      Download bleibt stundenlang kaputt (29.12. zweimal passiert).
#   2. Pruefsumme, Groesse, URL und Erwartung in scripts/fetch-tiles.mjs
#      eintragen (das Skript prueft beim Build Ausschnitt, Zoomstufe und Orte).
#
# Usage: scripts/build-tiles.sh [quelle.pmtiles]
#   Standard-Quelle: ~/projects/fahrplan-map-data/alps.pmtiles
set -euo pipefail

cd "$(dirname "$0")/.."

QUELLE="${1:-$HOME/projects/fahrplan-map-data/alps.pmtiles}"
ZIEL="public/tiles/alps.pmtiles"

# Erwarteter Ausschnitt. Aendert er sich, bricht der Build in fetch-tiles.mjs
# — dort stehen dieselben Zahlen plus die Orte, die drin sein muessen.
BBOX="9.0,45.3,12.6,48.3"
MAXZOOM=14

if [[ ! -f "$QUELLE" ]]; then
  echo "Quelle fehlt: $QUELLE" >&2
  echo "Ohne Angabe erwartet das Skript ~/projects/fahrplan-map-data/alps.pmtiles" >&2
  exit 1
fi

command -v pmtiles >/dev/null || {
  echo "pmtiles-CLI fehlt (go install github.com/protomaps/go-pmtiles@latest)" >&2
  exit 1
}

echo "== Quelle"
pmtiles show "$QUELLE" | sed -n '1,7p'

echo "== Kontrolle: Ausschnitt und Zoomstufe"
pmtiles show "$QUELLE" | grep -q "bounds: (long: 9.000000, lat: 45.300000) (long: 12.600000, lat: 48.300000)" || {
  echo "Ausschnitt ist nicht der erwartete ($BBOX)." >&2
  echo "Dann muessen ERWARTET und ORTE in scripts/fetch-tiles.mjs mitwandern." >&2
  exit 1
}
pmtiles show "$QUELLE" | grep -q "max zoom: $MAXZOOM" || {
  echo "Zoomstufe ist nicht $MAXZOOM — passt nicht zu PROTOMAPS_MAX_ZOOM." >&2
  exit 1
}

echo "== Kopieren"
mkdir -p "$(dirname "$ZIEL")"
cp "$QUELLE" "$ZIEL"
chmod 644 "$ZIEL"

echo "== Ergebnis"
ls -l "$ZIEL"
sha256sum "$ZIEL"

echo
echo "Weiter: Asset als Release hochladen (Release und Asset in EINEM Aufruf),"
echo "dann Pruefsumme, Groesse und URL in scripts/fetch-tiles.mjs eintragen."
