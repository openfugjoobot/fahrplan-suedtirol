import { StatusDot, PunctualityLabel } from "../../src/components/ui/StatusDot";
import { PunctualityNote } from "../../src/components/ui/PunctualityNote";
import { ConnectionRow } from "../../src/components/results/ConnectionRow";
import { NearbyDepartures } from "../../src/components/departures/NearbyDepartures";
import { CANCELLED_DEPARTURES, REAL_CONNECTIONS } from "./lib/fixtures";
import { LONG_NAME_CONNECTION } from "./lib/examples";
import {
  Bullets,
  Callout,
  Grid,
  H3,
  Lead,
  Note,
  Page,
  Specimen,
  SpecimenPair,
  Tok,
  TokenTable,
} from "./lib/ui";
import { DoDont, Preview, Shots, Tag } from "./lib/module-ui";

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="anatomy">
      {items.map((item, index) => (
        <li key={item}>
          <span className="anatomy-num">{index + 1}</span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------ Page 23 — flow: search */

export function FlowSearchPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Flows · search"
      title="Find a connection"
      right="Mals → Innichen, two changes"
    >
      <Lead>
        The common path in three screens: choose stops, read the list, open the detail. The example
        is a real trip shape from the fixtures: long enough to show two changes, a walk and a leg
        without real time.
      </Lead>

      <Shots
        items={[
          { file: "suche-light-de", alt: "1 · Search mask" },
          { file: "verbindungen-light-de", alt: "2 · Results" },
          { file: "details-light-de", alt: "3 · Detail" },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>What happens</H3>
          <Steps
            items={[
              "Type three characters; choose a stop from the flat relevance list.",
              "The mask emits one query with date, time, modes and only non-default options.",
              "The list shows the first page; the detail opens on the same object.",
              "The map follows the selected connection; a leg tap focuses that leg.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Edge cases</H3>
          <Bullets
            items={[
              "No hits: the form stays filled, the empty panel names the reason.",
              "Long stop names: the row truncates the name, never the time.",
              "Walk-only or replacement legs: the badge changes, the row stays the same.",
              "Earlier/later: a new search, not a cursor.",
            ]}
          />
        </div>
      </Grid>

      <Specimen label="Long name stress test" hint="truncation, not overflow">
        <Preview width={390}>
          <div className="live-frame">
            <ConnectionRow connection={LONG_NAME_CONNECTION} index={0} selected={false} onSelect={() => {}} />
          </div>
        </Preview>
      </Specimen>
      <DoDont
        dos={["Run the empty, error and long-name states before a review.", "Keep the map and the list on the same connection."]}
        donts={["Do not hide the form after a failed search.", "Do not truncate the departure time."]}
      />
    </Page>
  );
}

/* ------------------------------------------- Page 24 — flow: delay */

export function FlowDelayPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Flows · delay"
      title="Delay and connection"
      right="known, unknown, too tight"
    >
      <Lead>
        Delay is a claim about data. The UI may only make it when EFA carried a real time. The same
        rule decides whether a transfer is safe: a 4-minute change with 6 minutes of delay is not.
      </Lead>

      <Shots
        items={[
          { file: "verbindungen-light-de", alt: "Delay in the list" },
          { file: "details-light-de", alt: "Delay at the transfer" },
          { file: "abfahrten-light-de", alt: "Departure board" },
        ]}
      />

      <SpecimenPair label="PunctualityNote" hint="four states, one contract">
        <div className="stack" style={{ gap: "2.5mm" }}>
          <PunctualityNote sub="punctual" planned="11:12" delayMin={0} />
          <PunctualityNote sub="delay" planned="11:12" delayMin={6} />
          <PunctualityNote sub="planned" planned="11:12" />
          <PunctualityNote sub="none" />
        </div>
      </SpecimenPair>

      <Grid cols={2}>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "“On time” only for kind === “known” and delayMin === 0.",
              "Missing real time is “no realtime”, never a zero delay.",
              "A connection risk needs the transfer wait and the incoming delay.",
              "The companion repeats the same rule; it does not invent a prognosis.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Where it shows</H3>
          <TokenTable
            headers={["Place", "Component", "State"]}
            rows={[
              { token: "Row", value: "ConnectionRow", use: "Delay beside the time." },
              { token: "Detail", value: "DetailRail", use: "Delay at the stop node." },
              { token: "Departures", value: "NearbyDepartures", use: "Delta and status dot." },
              { token: "Companion", value: "CompanionView", use: "Next step and transfer risk." },
            ]}
          />
        </div>
      </Grid>
      <Callout title="The honesty bug this prevents" tone="warn">
        The prototype derived “on time” from a boolean difference. When EFA returned no real time,
        the UI still claimed punctuality. The union in <Tok>domain/punctuality.ts</Tok> makes that
        unrepresentable.
      </Callout>
    </Page>
  );
}

/* ---------------------------------------- Page 25 — flow: cancellation */

export function FlowCancelPage({ n, total }: { n: number; total: number }) {
  const cancelled = CANCELLED_DEPARTURES[0];
  return (
    <Page
      n={n}
      total={total}
      kicker="Flows · cancellation"
      title="Cancellation and message"
      right="mark the row, tell the reason"
    >
      <Lead>
        A cancelled run is not removed from the list. It keeps its place, loses its countdown and
        gets a label. The reason usually arrives as a message attached to the line or the stop.
      </Lead>

      <Shots
        items={[
          { file: "abfahrten-light-de", alt: "Cancelled departure" },
          { file: "meldungen-light-de", alt: "Message sheet" },
          { file: "meldungen-dark-de", alt: "Message sheet, dark", dark: true },
        ]}
      />

      <Grid cols={2}>
        <Specimen label="Cancelled states" hint="dot, label, row">
          <div className="stack" style={{ gap: "2.5mm" }}>
            <div className="row" style={{ gap: "2mm", alignItems: "center" }}>
              <StatusDot punctuality={{ kind: "unknown" }} />
              <PunctualityLabel punctuality={{ kind: "unknown" }} cancelled />
            </div>
            <div className="row" style={{ gap: "2mm", alignItems: "center" }}>
              <StatusDot punctuality={{ kind: "known", delayMin: 0 }} />
              <PunctualityLabel punctuality={{ kind: "known", delayMin: 0 }} cancelled />
            </div>
            <Note>
              Cancellation wins over punctuality: the label says cancelled even if EFA still carries
              a real time.
            </Note>
          </div>
        </Specimen>
        <Specimen label="Mapped from EFA" hint="dm.cancelled.json">
          {cancelled ? (
            <NearbyDepartures departures={[cancelled]} singleStop updatedAt={Date.now()} />
          ) : (
            <Note>No cancelled departure in the fixture.</Note>
          )}
        </Specimen>
      </Grid>

      <Grid cols={2}>
        <div className="stack">
          <H3>What the user sees</H3>
          <Steps
            items={[
              "The row stays in place and is marked cancelled.",
              "The message badge points to the reason, if EFA has one.",
              "The companion marks the leg as cancelled and offers a new search.",
              "Push sends only high and veryHigh messages, once per message id.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "Do not delete a cancelled connection; the absence would look like a bug.",
              "A cancelled leg keeps its times; they are the planned times.",
              "The message body is sanitised EFA HTML.",
              "No SIRI refs are joined to EFA ids; they are different namespaces.",
            ]}
          />
        </div>
      </Grid>
      <DoDont
        dos={["Keep the planned time visible.", "Link the message from the row or the detail."]}
        donts={["Do not show a countdown for a cancelled run.", "Do not hide the line number."]}
      />
    </Page>
  );
}

/* ------------------------------------------- Page 26 — flow: theme */

export function FlowThemePage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Flows · theme and size"
      title="Dark mode and large text"
      right="same geometry, three sizes"
    >
      <Lead>
        The theme changes colour, not layout. Text size changes the root scale, so every rem-based
        measure grows together. Both are set before the first paint and stored on the device.
      </Lead>

      <Shots
        items={[
          { file: "suche-light-de", alt: "Light" },
          { file: "suche-dark-de", alt: "Dark", dark: true },
          { file: "karte-dark-de", alt: "Map, dark", dark: true },
        ]}
      />

      <Grid cols={2}>
        <SpecimenPair label="Same row, both themes" hint="colour only">
          <div style={{ width: "100%" }}>
            <ConnectionRow connection={REAL_CONNECTIONS[0]!} index={0} selected={false} onSelect={() => {}} />
          </div>
        </SpecimenPair>
        <Specimen label="Text sizes" hint="100 %, 112.5 %, 125 %">
          <div className="stack" style={{ gap: "2mm" }}>
            <p style={{ fontSize: 10, margin: 0 }}>Normal · 100 %</p>
            <p style={{ fontSize: 11.25, margin: 0 }}>Large · 112.5 %</p>
            <p style={{ fontSize: 12.5, margin: 0 }}>Extra large · 125 %</p>
          </div>
          <Note>
            In the app the root font size comes from <Tok>data-text-size</Tok>; the boot script sets
            it before the first paint.
          </Note>
        </Specimen>
      </Grid>

      <Grid cols={2}>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "Dark mode is a token swap, not a second component.",
              "Contrast is computed from the hex values; a card cannot claim a ratio it does not have.",
              "The map follows the theme via a MutationObserver: light → standard, dark → contrast.",
              "Text size scales rem, never a single component.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Checklist</H3>
          <Bullets
            items={[
              "No colour literal outside tokens.css.",
              "Every new token exists in both themes.",
              "Line colours flip, and the badge text uses --on-line.",
              "Reduced motion sets durations to almost zero and end states explicitly.",
            ]}
          />
        </div>
      </Grid>

      <DoDont
        dos={["Compare the same screen in both themes.", "Check the 125 % size at 320 px width."]}
        donts={["Do not use text-white or bg-white.", "Do not animate a theme change."]}
      />
    </Page>
  );
}
