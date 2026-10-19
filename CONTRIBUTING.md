# Contributing

## Before a change
1. `npm run typecheck && npm run lint && npm test` must be green.
2. Changes touching the EFA layer need a fixture, not just a unit mock.

## Capturing an EFA fixture
```bash
curl -sS "https://efa.sta.bz.it/app/XML_DM_REQUEST?...&outputFormat=JSON" \
  -o src/efa/__fixtures__/dm.<case>.json
```
Commit the fixture and reference it from a mapper test. Fixtures are the only
source of truth for wire-format quirks — never encode EFA behaviour from memory.

## Testing expectations
| Change | Required |
|---|---|
| mapper or domain rule | unit test |
| new API route | integration test + zod schema |
| component behaviour | Testing Library test |
| user flow | Playwright spec in `e2e/` |

## Commit style
`type(scope): summary` — `feat(api)`, `fix(e2e)`, `docs(adr)`, `test(mappers)`.

## Style rules
- No colour literals outside `src/styles/tokens.css`.
- Icons only via `components/ui/Icon` with the shipped SVG names.
- Never render "pünktlich" unless `Punctuality.kind === "known"`.
