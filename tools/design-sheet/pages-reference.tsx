import {
  BASE_COLORS,
  CONTRAST_PAIRS,
  LINE_COLORS,
  MAP_COLORS,
  STATUS_COLORS,
  value,
} from "./lib/tokens";
import { CATALOG } from "./lib/catalog";
import { pageNumber } from "./lib/pages";
import {
  Bullets,
  Callout,
  Grid,
  H3,
  Lead,
  Note,
  Page,
  Tok,
  TokenTable,
} from "./lib/ui";
import { Tag } from "./lib/module-ui";

/* ------------------------------------------------ Page 27 — rules */

const RULES: Array<[string, string]> = [
  ["Punctuality", "“On time” only when Punctuality.kind === “known”. Enforced by the union, never by delayMin === 0."],
  ["Colours", "No colour literal outside tokens.css. Text on colour via --on-line, --on-delay, --on-cancel."],
  ["New tokens", "Define in both themes, otherwise the value silently falls back to the light one."],
  ["Icons", "Only through components/ui/Icon, with a name from lucide.ts."],
  ["Place names", "Only from EFA (mainLoc, STOP_NAME_WITH_PLACE, joined over omc). No translation table."],
  ["Persistence", "localStorage under fahrplan:* (src/lib/storageKeys.ts). Theme under fahrplan-theme. No accounts."],
  ["Realtime", "It is in realDateTime, not dateTime.rtTime. Missing means “no realtime”."],
  ["Earlier / later", "Not an EFA session: one search per page with a shifted window."],
  ["HTML from EFA", "Sanitised before rendering. No dangerouslySetInnerHTML without it."],
  ["Back gesture", "The top layer closes first: register the logical state with useBackLayer."],
  ["Touch targets", "44 px for anything tappable; chips may stay at 36 px."],
  ["Reduced motion", "Durations to almost zero, end states explicit."],
  ["Cache", "Headers in lib/http.ts, not in the route. Route handlers stay thin."],
  ["Layer boundaries", "Wire formats never leave efa/. A new field goes into domain/ and the mapper."],
  ["Privacy", "Position stays on the device. The server knows the plan and the phase, never a coordinate."],
];

const ADRS: Array<[string, string, string]> = [
  ["0001", "App Router", "One locale segment per language."],
  ["0002", "SQLite cache", "Server TTL cache; on Vercel the CDN."],
  ["0003", "No accounts", "localStorage; keys are a contract."],
  ["0004", "Punctuality union", "No false “on time”."],
  ["0005", "Product on sta-mbk", "Historical starting point."],
  ["0006", "Place names from EFA", "No translation table."],
  ["0007", "Companion", "Pure reducer, position local."],
  ["0008", "Native map controls", "MapLibre controls, no rebuild."],
  ["0009", "Camera as flight", "One flyTo contract for every movement."],
  ["0010", "UI state and back stack", "Layers are states, not routes."],
];

export function RulesPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Rules"
      title="Rules and accessibility"
      right="what a review will reject"
    >
      <Lead>
        The short version. If a value is missing here, the token is still the answer; the sheet is a
        map, not the terrain. The full text lives in AGENTS.md and the ADRs.
      </Lead>

      <div className="grid grid-2" style={{ gap: "2mm 6mm" }}>
        {RULES.map(([title, text], index) => (
          <div key={title} className="rule-item">
            <span
              style={{
                width: "4mm",
                height: "4mm",
                borderRadius: 999,
                border: "1px solid var(--ok)",
                color: "var(--ok)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 7,
                fontWeight: 700,
                marginTop: "0.4mm",
              }}
            >
              {index + 1}
            </span>
            <span>
              <b>{title}</b> — {text}
            </span>
          </div>
        ))}
      </div>

      <Grid cols={2}>
        <div className="stack">
          <H3>Accessibility</H3>
          <Bullets
            items={[
              "Every icon-only action has an accessible name.",
              "Focus is visible and follows the layer that opened.",
              "Targets are 44 px on touch; the sheet handle is not the only way to close.",
              "Contrast is at least 4.5:1 for text, 3:1 for UI shapes.",
              "Reduced motion is honoured by CSS and by the map (no essential).",
              "The map lives after the content in the DOM, so the keyboard reaches the list first.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Gates before a commit</H3>
          <pre className="doc-code" style={{ whiteSpace: "pre" }}>{`npm run typecheck   # tsc + strict config
npm run lint        # eslint
npm test            # vitest, one run
npm run build       # next build
npm run test:e2e    # playwright, desktop + mobile`}</pre>
          <Note>
            Tests run against fixtures, never against the live EFA. A new EFA field is captured as a
            fixture first, then mapped.
          </Note>
        </div>
      </Grid>

      <Callout title="The one rule that is easy to break">
        A missing real time is not a zero delay. If the data does not carry a prognosis, the UI says
        so — in the row, in the detail, and in the companion.
      </Callout>
    </Page>
  );
}

/* ------------------------------------------------ Page 28 — index */

export function IndexPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Reference"
      title="Index and checklist"
      right="modules, tokens, ADRs"
    >
      <Lead>
        Every module on this sheet with its file. The props matter for review and sit in the module
        header on its page. The file is verified while the sheet is built: a renamed export breaks
        the build, not the reader.
      </Lead>

      <TokenTable
        headers={["Module", "Page", "File"]}
        rows={CATALOG.modules.map((module) => ({
          token: module.name,
          value: `p. ${pageNumber(module.page)}`,
          use: module.file,
        }))}
      />

      <Grid cols={3}>
        <div className="stack">
          <H3>Tokens</H3>
          <TokenTable
            headers={["Family", "Count", "Page"]}
            rows={[
              { token: "Base & text", value: String(BASE_COLORS.length), use: "p. 2" },
              { token: "Status", value: String(STATUS_COLORS.length), use: "p. 3" },
              { token: "Lines", value: String(LINE_COLORS.length), use: "p. 4" },
              { token: "Map", value: String(MAP_COLORS.length), use: "p. 5" },
              { token: "Contrast pairs", value: String(CONTRAST_PAIRS.length), use: "p. 3" },
              { token: "Form & motion", value: "—", use: "p. 6–7" },
            ]}
          />
          <Note>
            Field radius <Tok>{value("--radius-field")}</Tok> · card <Tok>{value("--radius-card")}</Tok> · sheet{" "}
            <Tok>{value("--radius-sheet")}</Tok>.
          </Note>
        </div>

        <div className="stack">
          <H3>ADRs</H3>
          <ul className="doc-list" style={{ fontSize: 8, lineHeight: 1.35 }}>
            {ADRS.map(([id, decision]) => (
              <li key={id}>
                <b>{id}</b> {decision}
              </li>
            ))}
          </ul>
        </div>

        <div className="stack">
          <H3>New screen checklist</H3>
          <Bullets
            items={[
              "Does it reuse a module from the index?",
              "Is every new value a token, in both themes?",
              "Does it work at 320 px, 125 % text and dark?",
              "Are empty, loading, error and no-realtime designed?",
              "Is there a unit test and a Playwright spec?",
              "Does back close the layer before the page?",
              "Is the sheet rebuilt with the same commit?",
            ]}
          />
        </div>
      </Grid>

      <div className="row" style={{ gap: "2mm", flexWrap: "wrap", marginTop: "auto" }}>
        <Tag tone="brand">generated</Tag>
        <Tag>tokens.css</Tag>
        <Tag>real components</Tag>
        <Tag>real fixtures</Tag>
        <Tag>ADR 0001–0010</Tag>
      </div>
    </Page>
  );
}
