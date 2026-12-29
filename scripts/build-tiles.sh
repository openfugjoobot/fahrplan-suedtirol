#!/usr/bin/env bash
# Schneidet die Kartenkacheln der App aus dem Protomaps-Basemap.
#
# Ergebnis ist EIN Archiv mit genau dem Ausschnitt, den die Auskunft braucht:
# ganz Suedtirol (Salurn bis Brenner, Reschen bis Sillian) bis Zoom 14. Nicht
# die Alpen, nicht ganz Italien — die breitere Variante mit Trentino und
# Innsbruck (10.2,46.05 - 12.6,47.3) kostet 119 MB statt 76 MB, fuer Flaechen,
# die die Karte nur am Rand zeigt.
#
# Die Datei gehoert NICHT ins Repo. Nach dem Schnitt:
#   1. `gh release upload tiles-<OSM-Stand> <datei> --clobber`
#   2. Pruefsumme, Groesse und URL in scripts/fetch-tiles.mjs eintragen
#      (das Skript prueft beim Build auch Ausschnitt und Zoomstufe)
#
# Usage: scripts/build-tiles.sh [quelle.pmtiles]
#   Standard-Quelle: ~/projects/fahrplan-map-data/alps.pmtiles
#   (planetiler-Basemap, Protomaps-Schema v4; die Zoomstufe im Archiv muss
#   >= der hier geforderten sein)
set -euo pipefail

cd "$(dirname "$0")/.."

QUELLE="${1:-$HOME/projects/fahrplan-map-data/alps.pmtiles}"
ZIEL="public/tiles/alps.pmtiles"
# Ausschnitt: ganz Suedtirol mit etwas Rand. Die Grenzpunkte sind der Test:
#   Salurn   11.21 / 46.24   (Sueden, Unterland)
#   Reschen  10.50 / 46.83   (Westen)
#   Sillian  12.35 / 46.75   (Osten)
#   Brenner  11.50 / 47.00   (Norden)
# Der erste Schnitt endete bei 46.4 und schnitt das Unterland ab — Neumarkt
# und alles suedlich von Bozen hatten keinen Untergrund (29.12.).
BBOX="10.3,46.2,12.5,47.1"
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
