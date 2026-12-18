#!/usr/bin/env bash
# Fahrtbegleiter-Waechter: ein Aufruf des Minutentakts.
#
# Fuer den Dauerbetrieb auf dem Host (nicht im Agenten-Container) gedacht:
#
#   * * * * * CRON_SECRET=... /pfad/zu/companion-watch.sh >> /tmp/companion.log 2>&1
#
# Ohne diesen Cron laeuft der Begleiter nur im 10-Minuten-Takt des
# GitHub-Workflows. Fuer „nächster Halt" ist das zu grob, fuer Verspaetungen
# und Ausfaelle reicht es.
#
# Das Secret gehoert in die Crontab oder in eine Datei mit chmod 600 — nicht
# ins Repo.
set -euo pipefail

BASE="${COMPANION_BASE_URL:-https://fahrplan-suedtirol.vercel.app}"
SECRET="${CRON_SECRET:?CRON_SECRET fehlt}"

curl -fsS -X POST \
  -H "Authorization: Bearer ${SECRET}" \
  "${BASE}/api/companion/dispatch"
echo
