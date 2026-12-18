#!/usr/bin/env bash
# Fahrtbegleiter-Waechter: ein Aufruf des Minutentakts.
#
# Fuer den Dauerbetrieb auf dem Host (nicht im Agenten-Container) gedacht:
#
#   * * * * * { date -Is; . ~/.config/fahrplan-companion.env && /pfad/zu/companion-watch.sh; } >> /tmp/fahrplan-companion.log 2>&1
#
# Gelesen wird `COMPANION_CRON_SECRET` (eigener Schluessel nur fuer den Host);
# `CRON_SECRET` funktioniert weiterhin als Rueckfall.
#
# Ohne diesen Cron laeuft der Begleiter nur im 10-Minuten-Takt des
# GitHub-Workflows. Fuer „nächster Halt" ist das zu grob, fuer Verspaetungen
# und Ausfaelle reicht es.
#
# Das Secret gehoert in die Crontab oder in eine Datei mit chmod 600 — nicht
# ins Repo.
set -euo pipefail

BASE="${COMPANION_BASE_URL:-https://fahrplan-suedtirol.vercel.app}"
SECRET="${COMPANION_CRON_SECRET:-${CRON_SECRET:-}}"
if [ -z "$SECRET" ]; then
  echo "COMPANION_CRON_SECRET (oder CRON_SECRET) fehlt" >&2
  exit 1
fi

curl -fsS -X POST \
  -H "Authorization: Bearer ${SECRET}" \
  "${BASE}/api/companion/dispatch"
echo
