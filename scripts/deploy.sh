#!/usr/bin/env bash
# Ein Befehl für einen Deploy: bauen, starten, aufräumen.
#
# Warum das Aufräumen hier steht: jeder Build dieser Next.js-App legt Layer
# für node_modules und .next an und schreibt einen Build-Cache-Eintrag. Ohne
# Prune wächst /var/lib/docker bei jedem Deploy um ~1 GB, bis die Platte voll
# ist und der nächste Build mit "ENOSPC" abbricht (passiert am 2026-10-22).
#
# Usage: scripts/deploy.sh [--keep-cache]
#   --keep-cache  Build-Cache behalten (nur sinnvoll, wenn man gleich noch
#                 einmal baut; danach bitte selbst prune laufen lassen).
set -euo pipefail

cd "$(dirname "$0")/.."

KEEP_CACHE=0
[[ "${1:-}" == "--keep-cache" ]] && KEEP_CACHE=1

echo "== build + up"
docker compose up -d --build

echo "== warten auf health"
for _ in $(seq 1 30); do
  status=$(docker inspect --format '{{.State.Health.Status}}' fahrplan-produkt-app-1 2>/dev/null || echo missing)
  [[ "$status" == "healthy" ]] && break
  sleep 2
done
echo "   health: ${status:-unbekannt}"

if [[ "$KEEP_CACHE" == "0" ]]; then
  echo "== Aufräumen (Dangling Images + Build-Cache auf 2 GB begrenzen)"
  # -af: auch ungenutzte Tags. Beim Builder -f statt -a: der Cache bleibt
  #    nutzbar, nur der Rest über dem Limit fliegt. Neuere Docker-Versionen
  #    nennen das Flag --reserved-space, ältere --keep-storage.
  docker image prune -af
  docker builder prune -f --reserved-space 2GB 2>/dev/null ||
    docker builder prune -f --keep-storage 2GB
fi

echo "== Ergebnis"
docker system df
df -h / | tail -1
