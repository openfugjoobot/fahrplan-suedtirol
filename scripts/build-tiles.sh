#!/usr/bin/env bash
# Schneidet die Kartenkacheln der App aus dem Protomaps-Basemap.
#
# Ergebnis ist EIN Archiv mit genau dem Ausschnitt, den die Auskunft braucht:
# Suedtirol (inkl. Brenner) bis Zoom 14. Nicht die Alpen, nicht ganz Italien —
# die breitere Variante (9.9,45.7 - 12.7,47.6) kostet 126 MB statt 38 MB bei
# z13 und 229 statt 63 MB bei z14, fuer Flaechen, die die Karte nie zeigt.
#
# Die Datei gehoert NICHT ins Repo. Nach dem Schnitt:
#   1. `gh release create tiles-<OSM-Stand> public/tiles/alps.pmtiles`
#   2. Pruefsumme + Groesse in scripts/fetch-tiles.mjs eintragen
#
# Usage: scripts/build-tiles.sh [quelle.pmtiles]
#   Standard-Quelle: ~/projects/fahrplan-map-data/alps.pmtiles
#   (planetiler-Basemap, Protomaps-Schema v4; die Zoomstufe im Archiv muss
#   >= der hier geforderten sein)
set -euo pipefail

cd "$(dirname "$0")/.."

QUELLE="${1:-$HOME/projects/fahrplan-map-data/alps.pmtiles}"
ZIEL="public/tiles/alps.pmtiles"
BBOX="10.4,46.4,12.5,47.1"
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
pmtiles show "$QUELLE" | sed -n '1,6p'

echo "== Schnitt: bbox=$BBOX maxzoom=$MAXZOOM"
mkdir -p "$(dirname "$ZIEL")"
pmtiles extract "$QUELLE" "$ZIEL" --bbox="$BBOX" --maxzoom="$MAXZOOM" --overfetch=0.05

echo "== Kontrolle"
pmtiles show "$ZIEL" | sed -n '1,8p'
ls -l "$ZIEL"
sha256sum "$ZIEL"

echo
echo "Weiter: Asset als Release hochladen, dann Pruefsumme und Groesse in"
echo "scripts/fetch-tiles.mjs eintragen (sonst bricht jeder Build ab)."
