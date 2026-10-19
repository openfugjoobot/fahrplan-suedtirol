# ADR 0001 — Next.js App Router

## Context
The prototype ran a Vite SPA against a separate Express proxy. Two deployments,
two build systems and no server rendering for timetable data.

## Decision
Use Next.js 15 with the App Router. API routes live in `app/api/`, the UI in
`app/page.tsx` and `components/`.

## Consequences
- One deployment and one build for UI and API.
- Route handlers are thin; business logic stays in `server/usecases`.
- Leaflet must be a client component with a dynamic import.
