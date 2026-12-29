#!/usr/bin/env bash
# Schneidet die Kartenkacheln der App aus dem Protomaps-Basemap.
#
# Ergebnis ist EIN Archiv mit genau dem Ausschnitt, den die Auskunft braucht:
# die Bahnachse Trento - Bozen - Brenner - Innsbruck, inklusive ganz Suedtirol
# (Meran, Vinschgau, Pustertal) bis Zoom 14. Nicht die Alpen, nicht ganz
# Oberitalien: die 136 MB kommen fast ganz aus den beiden dichten
# Stadtgebieten an den Enden.
#
# Die Datei gehoert NICHT ins Repo. Nach dem Schnitt:
#   1. `gh release create tiles-<Datum> <datei> --title … --notes …` — Release
#      und Asset in EINEM Aufruf. Wird erst das Release und danach das Asset
#      hochgeladen, cached GitHubs CDN die 404 auf dem Pfad und der Download
#      bleibt stundenlang kaputt (29.12. zweimal passiert).
#   2. Pruefsumme, Groesse, URL und Erwartung in scripts/fetch-tiles.mjs
#      eintragen (das Skript prueft beim Build Ausschnitt, Zoomstufe und Orte)
#
# Usage: scripts/build-tiles.sh [quelle.pmtiles]
#   Standard-Quelle: ~/projects/fahrplan-map-data/alps.pmtiles
#   (planetiler-Basemap, Protomaps-Schema v4; die Zoomstufe im Archiv muss
#   >= der hier geforderten sein)
set -euo pipefail

cd "$(dirname "$0")/.."

QUELLE="${1:-$HOME/projects/fahrplan-map-data/alps.pmtiles}"
ZIEL="public/tiles/alps.pmtiles"
# Ausschnitt: die Bahnachse Trento - Bozen - Brenner - Innsbruck. Die
# Grenzpunkte sind der Test:
#   Trento   11.12 / 46.07   (Sueden, ausserhalb der Provinz)
#   Salurn   11.21 / 46.24   (Suedtiroler Unterland)
#   Reschen  10.50 / 46.83   (Westen)
#   Sillian  12.35 / 46.75   (Osten)
#   Brenner  11.50 / 47.00   (Norden)
#   Innsbruck 11.39 / 47.27  (Norden, ausserhalb der Provinz)
# Der erste Schnitt endete bei 46.4 und schnitt das Unterland ab — Neumarkt
# und alles suedlich von Bozen hatten keinen Untergrund (29.12.).
BBOX="10.3,45.95,12.5,47.4"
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
