# Design sheet

`design-sheet.pdf` — 18 A4 pages: colours (light and dark on every card), type,
form, motion, the UI primitives, rows, surfaces, map, companion, the icon set,
real screens and the hard rules. English, because the sheet is a reference
document and not app copy.

**The PDF is generated, never edited.**

```bash
npm run design:sheet             # writes docs/design/design-sheet.pdf
npm run design:sheet -- --shots  # also writes page PNGs to /tmp/opencode/design-sheet
```

## How it stays truthful

- The generator lives in `tools/design-sheet/` and is its own Vite project, so it
  is outside `src/` and outside the app gates (`tsconfig.json` and
  `eslint.config.mjs` exclude `tools/`).
- Colours, radii, motion and type sizes are **parsed from
  `src/styles/tokens.css`** at build time (`lib/tokens.ts`, `?raw` import). A new
  token appears in the sheet without anyone editing the sheet.
- Contrast ratios are computed from those hex values (`contrast()`), so a card
  cannot claim a ratio it does not have.
- The component specimens are the **real components** (`LineBadge`,
  `IconButton`, `InputField`, `StatePanel`, `Spinner`, `Icon`, `Disclosure`),
  rendered in both themes (`data-theme="dark"` on a wrapper).
- Screens come from `public/landing/mockups` — the shipped app, not a mock-up.
- Printing is Chromium via Playwright (`page.pdf`, A4, `printBackground`), so the
  text is selectable and the fonts are the real Archivo/Bricolage files.

After a token change, rebuild the PDF in the same commit as the token. Do not
paste colours into the sheet by hand — the sheet will disagree with the app.

## Known finding

The `invalid` field specimen shows no red border: `InputField` sets
`border-[var(--cancel)]` next to `border-[var(--line)]`, and Tailwind emits both
in an order where the line colour wins (same property, different arbitrary
value). `aria-invalid` is set, the border is not. Reported, not fixed here.
