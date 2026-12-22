import { Callout, Grid, H3, Lead, Note, Page, Tok, TokenTable } from "./lib/ui";
import { value } from "./lib/tokens";

const LIGHT_SHOTS: Array<[string, string]> = [
  ["suche-light-de", "Search mask, empty"],
  ["verbindungen-light-de", "Connections"],
  ["abfahrten-light-de", "Departures"],
  ["details-light-de", "Trip detail"],
];

const DARK_SHOTS: Array<[string, string]> = [
  ["suche-dark-de", "Search mask, dark"],
  ["karte-dark-de", "Map, dark"],
  ["abfahrten-dark-de", "Departures, dark"],
  ["meldungen-dark-de", "Messages, dark"],
];

export function ContextPage({ n, total }: { n: number; total: number }) {
  return (
    <Page n={n} total={total} kicker="In context" title="The same sheet, on the screen" right="iPhone 740 × 1532">
      <Lead>
        These are the shipped screens, not a mock-up: the search mask, the results, the departure list
        and the trip detail, each in the light and in the dark theme. Compare a colour card on page 2 with
        what it looks like here.
      </Lead>
      <Grid cols={4}>
        {LIGHT_SHOTS.map(([file, label]) => (
          <div key={file} className="stack" style={{ gap: "1.5mm" }}>
            <img className="shot" src={`/landing/mockups/${file}.webp`} alt={label} />
            <p className="doc-note" style={{ fontSize: 8 }}>
              {label}
            </p>
          </div>
        ))}
      </Grid>
      <Grid cols={4}>
        {DARK_SHOTS.map(([file, label]) => (
          <div key={file} className="stack" style={{ gap: "1.5mm" }}>
            <img className="shot shot-dark" src={`/landing/mockups/${file}.webp`} alt={label} />
            <p className="doc-note" style={{ fontSize: 8 }}>
              {label}
            </p>
          </div>
        ))}
      </Grid>
      <Grid cols={3}>
        <Callout title="Same geometry">
          Nothing jumps between the themes: the dark screens differ in colour, not in layout. Compare
          the departure rows at the same position.
        </Callout>
        <Callout title="Chrome colour">
          The browser chrome and the status bar are painted with <Tok>--chrome-color</Tok> in both
          themes: same brand blue, no seam between system bar and app.
        </Callout>
        <Callout title="Line colours flip">
          On the dark screens the train badge is violet and the bus badge light blue; the badge text
          turns dark with them (<Tok>--on-line</Tok>).
        </Callout>
      </Grid>
    </Page>
  );
}

const RULES: Array<[string, string]> = [
  ["Punctuality", "“On time” only when Punctuality.kind === “known”. Enforced by the union, never by delayMin === 0."],
  ["Colours", "No colour literal outside tokens.css. No text-white / bg-white in components. Text on colour via --on-line, --on-delay, --on-cancel."],
  ["New tokens", "Define in both themes, otherwise the value silently falls back to the light one."],
  ["Icons", "Only through components/ui/Icon with a name from lucide.ts."],
  ["Place names", "Only from EFA (mainLoc, STOP_NAME_WITH_PLACE, joined over omc). No translation table."],
  ["Persistence", "localStorage under fahrplan:* (src/lib/storageKeys.ts). The theme lives under fahrplan-theme. No accounts."],
  ["Realtime", "It is in realDateTime, not dateTime.rtTime. If it is missing, the UI says “no realtime”."],
  ["Earlier / later", "Not an EFA session: one search per page with a shifted window (lib/shiftDateTime)."],
  ["HTML from EFA", "Sanitised before rendering (efa/sanitize.ts). No dangerouslySetInnerHTML without it."],
  ["Layers", "The back gesture closes the top layer: register the logical state with useBackLayer."],
  ["Touch targets", "44 px for anything tappable; chips may stay at 36 px like the rest of the app."],
  ["Reduced motion", "prefers-reduced-motion sets durations to almost zero and end states explicitly."],
  ["Cache", "Cache headers live in lib/http.ts, not in the route. Route handlers stay thin: Zod → use-case → cachedJson."],
  ["Layer boundaries", "Wire formats never leave efa/. The UI needs a field → put it in domain/ and set it in the mapper."],
];

export function RulesPage({ n, total }: { n: number; total: number }) {
  return (
    <Page n={n} total={total} kicker="Rules" title="Do and do not" right="from AGENTS.md">
      <Lead>
        The short version of what a reviewer will reject. If a value is missing here, the token is still
        the answer — the sheet is a map, not the terrain.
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

      <div className="grid grid-2">
        <div className="stack">
          <H3>Where things live</H3>
          <TokenTable
            headers={["Path", "Layer", "Contents"]}
            rows={[
              { token: "src/efa", value: "wire", use: "Client, endpoints, mappers, fixtures. Wire formats stay here." },
              { token: "src/domain", value: "rules", use: "Pure types and rules. No EFA, no React." },
              { token: "src/server", value: "use cases", use: "Cache and orchestration." },
              { token: "src/app/api", value: "routes", use: "Thin: Zod in, JSON out." },
              { token: "src/hooks", value: "state", use: "React Query and UI state." },
              { token: "src/lib", value: "helpers", use: "No UI: date, label, text, geo." },
              { token: "src/components", value: "UI", use: "One folder per domain, primitives in ui/." },
            ]}
          />
        </div>
        <div className="stack">
          <H3>Gates before a commit</H3>
          <pre className="doc-code" style={{ whiteSpace: "pre" }}>{`npm run typecheck   # tsc + strict config
npm run lint        # eslint
npm test            # vitest, one run
npm run build       # next build`}</pre>
          <Note>
            Tests run against fixtures, never against the live EFA server. A new EFA field is captured as
            a fixture first, then mapped.
          </Note>
        </div>
      </div>

      <div className="stack">
        <H3>Decisions already taken (docs/adr)</H3>
        <TokenTable
          headers={["ADR", "Decision", "Consequence"]}
          rows={[
            { token: "0001", value: "App Router", use: "Next.js App Router, one locale segment per language." },
            { token: "0002", value: "SQLite cache", use: "Server cache with TTL; on Vercel the CDN does the work." },
            { token: "0003", value: "No accounts", use: "localStorage, no login, keys are a contract." },
            { token: "0004", value: "Punctuality", use: "The known/unknown union that forbids a false “on time”." },
            { token: "0006", value: "Place names", use: "Only from EFA, never translated." },
            { token: "0007", value: "Companion", use: "Pure reducer, position stays on the device." },
          ]}
        />
      </div>

      <Grid cols={3}>
        <Callout title="Sheet build">
          This PDF is generated: <Tok>npm run design:sheet</Tok>. Values are parsed from{" "}
          <Tok>tokens.css</Tok> and components are the real ones — never edit the PDF by hand.
        </Callout>
        <Callout title="Radii and sizes">
          Field radius {value("--radius-field")} · card {value("--radius-card")} · sheet{" "}
          {value("--radius-sheet")} · badge {value("--radius-badge")} · pill 999 px.
        </Callout>
        <Callout title="Motion budget">
          {value("--motion-fast")} / {value("--motion-base")} / {value("--motion-slow")}; nothing above
          320 ms. Sheets and nodes may spring, text never does.
        </Callout>
      </Grid>
    </Page>
  );
}
