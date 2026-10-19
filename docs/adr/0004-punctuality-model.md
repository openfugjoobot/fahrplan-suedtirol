# ADR 0004 — Punctuality as a discriminated union

## Context
The prototype derived "delayed" from a boolean difference between planned and
real time. When EFA returned no real time, the UI still claimed "pünktlich".
Departure data additionally keeps its real time in a sibling field
(`realDateTime`), which the prototype never read.

## Decision
Model punctuality as `{ kind: "known"; delayMin } | { kind: "unknown" }`.
`derivePunctuality` reads `controlled.delayMinutes` first, then the clock
difference with midnight rollover. Components accept the union, so rendering
"pünktlich" for unknown data does not type-check.

## Consequences
- The honesty bug cannot regress without a type error.
- Fixtures assert 7 delayed departures in a real EFA response.
