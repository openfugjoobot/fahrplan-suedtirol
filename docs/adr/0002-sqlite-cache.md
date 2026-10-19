# ADR 0002 — SQLite cache instead of an in-memory map

## Context
The prototype cached EFA responses in a `Map` that vanished on every restart and
could not be inspected. Concurrent identical requests each hit EFA.

## Decision
`TtlCache` stores JSON values in SQLite with an expiry column and collapses
concurrent misses for the same key into one upstream call.

## Consequences
- Cache survives restarts and is inspectable with any SQLite client.
- TTLs are per endpoint (`src/server/cache/store.ts → TTL`).
- Paging (`tripNext`) is intentionally not cached; the session advances.
