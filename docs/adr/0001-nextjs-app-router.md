# ADR 0001 — Next.js mit App Router

## Kontext

Der Prototyp war eine Vite-SPA gegen einen separaten Express-Proxy: zwei
Deployments, zwei Build-Systeme und kein Server-Rendering für Fahrplandaten.

## Entscheidung

Next.js 15 mit dem App Router. API-Routen liegen unter `app/api/`, die UI in
`app/[locale]/page.tsx` und `components/`. Die Sprache ist ein URL-Segment.

## Folgen

- Ein Deployment und ein Build für UI und API.
- Route Handler bleiben dünn; die Logik steht in `server/usecases`.
- Karte und andere Browser-APIs sind Client-Komponenten mit dynamischem Import
  (heute MapLibre statt Leaflet).
