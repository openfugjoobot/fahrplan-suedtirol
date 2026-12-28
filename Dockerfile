FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

# Nur die Laufzeit-Abhaengigkeiten, separat gebaut.
#
# Vorher kopierte der Runner `node_modules` aus der `deps`-Stage — also alles
# inklusive TypeScript, ESLint, Playwright und Vite. Das Image trug damit
# Werkzeug, das im Betrieb nie laeuft, und jede Luecke in einem Dev-Paket
# landete im ausgelieferten Abbild.
#
# Eigene Stage, weil `better-sqlite3` beim Installieren kompiliert werden muss:
# die Werkzeugkette gehoert hierher ins Bauen, nicht in die Laufzeit.
FROM node:22-bookworm-slim AS prod-deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Next fuehrt beim Build die Route-Module aus. Das Skript gibt der DB einen
# eigenen Pfad unter /tmp, sonst kollidiert der Build mit dem laufenden
# Container, der seine Datenbank im Volume haelt ("database is locked").
RUN npm run build:ci

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next ./.next
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
# Datenverzeichnis mit dem Benutzer des Basisabbilds anlegen und uebergeben.
#
# Hinweis fuer bestehende Installationen: ein bereits vorhandenes benanntes
# Volume behaelt seine Besitzer (root). Der Container laeuft jetzt als `node`
# und kann dort nicht schreiben. Einmalig nachziehen:
#
#   docker run --rm -v <stack>_cache-data:/data busybox chown -R 1000:1000 /data
#
# Ein frisches Volume erbt die Rechte aus dem Abbild und braucht das nicht.
RUN mkdir -p /app/data && chown -R node:node /app/data /app/.next
USER node
VOLUME ["/app/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npx", "next", "start", "-p", "3000"]
