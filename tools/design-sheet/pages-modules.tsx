import { useState } from "react";
import { Icon } from "../../src/components/ui/Icon";
import { IconButton } from "../../src/components/ui/IconButton";
import { InputField } from "../../src/components/ui/InputField";
import { LineBadge } from "../../src/components/ui/LineBadge";
import { StatusDot, PunctualityLabel } from "../../src/components/ui/StatusDot";
import { DeltaText } from "../../src/components/ui/PunctualityNote";
import { StatePanel } from "../../src/components/ui/StatePanel";
import { ListLoading } from "../../src/components/ui/ListLoading";
import { Disclosure } from "../../src/components/ui/Disclosure";
import { Sheet, SheetBody, SheetHeader } from "../../src/components/ui/Sheet";
import { ConnectionRow } from "../../src/components/results/ConnectionRow";
import { DetailRail } from "../../src/components/detail/DetailRail";
import { NearbyDepartures } from "../../src/components/departures/NearbyDepartures";
import { EfaRichText } from "../../src/components/ui/EfaRichText";
import { AlertBanner } from "../../src/components/messages/AlertBanner";
import { CATALOG } from "./lib/catalog";
import { REAL_CONNECTIONS, REAL_DEPARTURES } from "./lib/fixtures";
import { JOURNEY, EXAMPLE_MESSAGE } from "./lib/examples";
import { MAP_COLORS } from "./lib/tokens";
import {
  Bullets,
  Callout,
  Grid,
  H3,
  Lead,
  Note,
  Page,
  Specimen,
  Tok,
  TokenTable,
} from "./lib/ui";
import { Anatomy, DoDont, ModuleMeta, Preview, Props, Shot, Shots, Tag } from "./lib/module-ui";

function entry(id: string) {
  const found = CATALOG.modules.find((module) => module.id === id);
  if (!found) throw new Error(`Modul fehlt im Katalog: ${id}`);
  return found;
}

const noop = () => {};

/* --------------------------------------------------- Page 10 — shell */

export function ShellPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · shell"
      title="Shell and navigation"
      right="one header, four actions"
    >
      <Lead>
        The header is the only permanent chrome. Brand left, then the four things people reach for:
        map, messages, settings, and the companion while a trip is running. Everything else is a
        layer that the back gesture can close.
      </Lead>
      <ModuleMeta entry={entry("shell-header")} />

      <Grid cols={2}>
        <Specimen label="Header actions" hint="IconButton, 44 px on touch">
          <div className="row" style={{ gap: "2mm", flexWrap: "wrap" }}>
            <IconButton icon="map" label="Map" size="touch" tone="soft" />
            <IconButton icon="megaphone" label="Messages" size="touch" tone="soft" />
            <IconButton icon="settings" label="Settings" size="touch" tone="muted" />
            <IconButton icon="compass" label="Companion" size="touch" tone="brand" />
          </div>
          <p className="doc-note" style={{ marginTop: "2mm" }}>
            The companion entry appears only while a trip is active.
          </p>
        </Specimen>
        <Specimen label="Settings menu" hint="logical layer, not a route">
          <div className="stack" style={{ gap: "1mm", fontSize: 9 }}>
            <span>Map · Vehicles · Push</span>
            <span>Appearance · Text size</span>
            <span>Language · Journey book · About</span>
          </div>
          <p className="doc-note" style={{ marginTop: "2mm" }}>
            Opened state is registered with <Tok>useBackLayer</Tok>, so Android back closes the menu
            before it leaves the page.
          </p>
        </Specimen>
      </Grid>

      <Shots
        items={[
          { file: "suche-light-de", alt: "Header, light theme" },
          { file: "suche-dark-de", alt: "Header, dark theme", dark: true },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Anatomy</H3>
          <Anatomy
            items={[
              "Brand link: wordmark and dot, always the way back to the timetable.",
              "Map and messages: icons with a text label from md upwards.",
              "Settings: opens the menu layer; theme, text size and language live here.",
              "Companion: only with an active trip, with a live dot.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "No second navigation bar under the header. Layers are states, not pages.",
              "Touch targets are 44 px; icons alone are never the only label.",
              "The theme toggle sets data-theme on <html>; the map follows via MutationObserver.",
            ]}
          />
        </div>
      </Grid>

      <DoDont
        dos={["Use the header for destinations, not for actions inside a sheet.", "Keep the companion entry hidden until it can do something."]}
        donts={["Do not add a fifth permanent action.", "Do not use colour alone for the live dot; the label says it too."]}
      />
    </Page>
  );
}

/* ------------------------------------------------ Page 11 — sheets */

export function SurfacesPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · surfaces"
      title="Sheets and layers"
      right="one surface, three snaps"
    >
      <Lead>
        A sheet is a surface, not a page. The same <Tok>Sheet</Tok> is the result list, the detail
        and the message list; <Tok>DragSheet</Tok> adds the three snap levels on mobile. Only one
        sheet is open at a time.
      </Lead>
      <ModuleMeta entry={entry("sheet")} />

      <Grid cols={2}>
        <Specimen label="Sheet" hint="header, body, optional footer">
          <div className="live-frame">
            <Sheet ariaLabel="Example sheet" onClose={noop}>
              <SheetHeader>Verbindungen</SheetHeader>
              <SheetBody>
                <p className="doc-note" style={{ margin: 0, padding: "3mm" }}>
                  The body scrolls on its own. The header stays; the footer holds the paging or the
                  primary action.
                </p>
              </SheetBody>
            </Sheet>
          </div>
        </Specimen>
        <Specimen label="Snap levels" hint="DragSheet on mobile">
          <TokenTable
            headers={["Snap", "Height", "Shows"]}
            rows={[
              { token: "peek", value: "35 %", use: "Handle and the first row." },
              { token: "half", value: "70 %", use: "List, still above the map." },
              { token: "full", value: "100 %", use: "Detail, below the header." },
            ]}
          />
          <Note>
            Peek keeps the detail non-interactive so a tap first opens the sheet. The map inset
            follows the height, it is not a fixed number.
          </Note>
        </Specimen>
      </Grid>

      <Grid cols={2}>
        <div className="stack">
          <H3>Anatomy</H3>
          <Anatomy
            items={[
              "Grab handle on mobile; the header is the title block.",
              "Body scrolls, footer stays; no nested scroll containers.",
              "One layer at a time; the map stays visible behind it.",
              "Escape and the back gesture close the top layer.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "No second mask: every sheet sits in the same z-30 layer.",
              "Peek, half and full are states; they are not routes and not history entries.",
              "The map inset comes from the sheet height, not from a fixed number.",
              "Focus moves into a modal sheet and returns to the trigger on close.",
            ]}
          />
        </div>
      </Grid>

      <Props
        rows={[
          { prop: "ariaLabel", type: "string", note: "Names the dialog for screen readers." },
          { prop: "role", type: "dialog", note: "Enables the focus trap." },
          { prop: "modal", type: "boolean", note: "False for the detail beside the list." },
          { prop: "onClose", type: "() => void", note: "Escape and the close button." },
        ]}
      />
      <DoDont
        dos={["Use one sheet per layer.", "Keep the map visible behind the surface."]}
        donts={["Do not rebuild the sheet per domain.", "Do not add a second mask or a higher z-index."]}
      />
    </Page>
  );
}

/* --------------------------------------------- Page 11 — search field */

export function SearchFieldPage({ n, total }: { n: number; total: number }) {
  const [value, setValue] = useState("Meran, Bahnhof");
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · search"
      title="Search field and suggestions"
      right="three characters, one flat list"
    >
      <Lead>
        The field searches only after the third character. It never opens an empty panel on focus.
        Suggestions are one relevance list, not four groups; the star sits next to the option, not
        inside it.
      </Lead>
      <ModuleMeta entry={entry("stop-suggestions")} />

      <Grid cols={2}>
        <Specimen label="Empty" hint="no list on focus">
          <InputField placeholder="Von" value="" readOnly />
        </Specimen>
        <Specimen label="Filled" hint="chosen stop is locked">
          <InputField value={value} onChange={setValue} leading={<Icon name="map-pin" size={14} />} />
        </Specimen>
        <Specimen label="Below the threshold" hint="one line, no list">
          <InputField value="Me" onChange={setValue} />
          <p className="doc-note" style={{ marginTop: "1.5mm" }}>
            At least 3 characters.
          </p>
        </Specimen>
        <Specimen label="Invalid" hint="aria-invalid is set">
          <InputField value="Meran" onChange={setValue} invalid />
        </Specimen>
      </Grid>

      <Shots
        small
        items={[
          { file: "schnellwahl-light-de", alt: "Open suggestion list, light", },
          { file: "schnellwahl-dark-de", alt: "Open suggestion list, dark", dark: true },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Anatomy</H3>
          <Anatomy
            items={[
              "Leading icon (map-pin) and optional locate button.",
              "Input with the stop name; the list is locked after a choice.",
              "Star: favourite toggle, a sibling of the option button.",
              "Hint line under the field for the 3-character rule or a location error.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "The typed part is bold and brand-coloured, never colour alone.",
              "Maximum six suggestions, sorted by EFA quality; equal values keep server order.",
              "The back arrow closes the field, the X clears the text.",
            ]}
          />
        </div>
      </Grid>

      <DoDont
        dos={["Show the 3-character line instead of an empty list.", "Keep the list inside the card flow so the keyboard cannot cover it."]}
        donts={["Do not group by stop/address/street/place.", "Do not nest the favourite button inside the option button."]}
      />
    </Page>
  );
}

/* ---------------------------------------------- Page 12 — search mask */

export function SearchMaskPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · search"
      title="Search mask and filters"
      right="one form, four decisions"
    >
      <Lead>
        Start, target, date and time, then the transport modes and filters. The mask is one card, not
        a wizard. On mobile it starts closed so the map is visible; a deep link opens it again.
      </Lead>
      <ModuleMeta entry={entry("input-field")} />

      <Specimen label="Mask" hint="390 px · start, target, swap, date/time">
        <Preview width={390}>
        <div className="stack" style={{ gap: "2mm" }}>
          <div className="row" style={{ gap: "2mm", alignItems: "center" }}>
            <div style={{ flex: 1 }}>
              <InputField bare value="Mals, Bahnhof" readOnly leading={<Icon name="map-pin" size={14} />} />
            </div>
            <IconButton icon="arrow-up-down" label="Swap" size="sm" tone="soft" />
          </div>
          <div className="row" style={{ gap: "2mm", alignItems: "center" }}>
            <div style={{ flex: 1 }}>
              <InputField bare value="Innichen, Bahnhof" readOnly leading={<Icon name="map-pin" size={14} />} />
            </div>
            <IconButton icon="locate-fixed" label="Use my location" size="sm" tone="brand" />
          </div>
          <div className="row" style={{ gap: "2mm" }}>
            <InputField bare value="18.10.2026" readOnly />
            <InputField bare value="10:00" readOnly />
          </div>
          <div className="row" style={{ gap: "1.5mm", flexWrap: "wrap" }}>
            <Tag>Bus</Tag>
            <Tag>Train</Tag>
            <Tag>Cable car</Tag>
            <Tag>Walk fast</Tag>
            <Tag>Changes: any</Tag>
          </div>
        </div>
        </Preview>
      </Specimen>

      <Shots
        tiny
        items={[
          { file: "suche-light-de", alt: "Mask, light" },
          { file: "filter-light-de", alt: "Filters open" },
          { file: "suche-dark-de", alt: "Mask, dark", dark: true },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Modules used</H3>
          <TokenTable
            headers={["Module", "Responsibility", "Rule"]}
            rows={[
              { token: "SearchSheet", value: "Form state", use: "Owns the values, emits one query." },
              { token: "StopCombobox", value: "Stop choice", use: "3 characters, flat list." },
              { token: "ModeButtons", value: "Modes", use: "At least one mode stays on." },
              { token: "FilterControls", value: "Routing", use: "Only non-default values go into the link." },
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "A query is a new search; earlier/later is a shifted window, not an EFA session.",
              "The active field decides where a map tap lands (start or target).",
              "Date and time stay empty for “now”, so the minute tick does not change the query key.",
            ]}
          />
        </div>
      </Grid>
      <DoDont
        dos={["Keep the swap and locate buttons next to the field they affect.", "Open the mask for deep links that carry a stop or a connection."]}
        donts={["Do not put filters on a second page.", "Do not persist a relative “now” as a fixed timestamp."]}
      />
    </Page>
  );
}

/* ----------------------------------------------- Page 13 — result row */

export function ResultsRowPage({ n, total }: { n: number; total: number }) {
  const [selected, setSelected] = useState(0);
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · results"
      title="Result row"
      right="one row, one target"
    >
      <Lead>
        A row answers four questions without a second tap: when, how long, with which lines, and how
        many changes. The whole row is the target; there is no small arrow on the side.
      </Lead>
      <ModuleMeta entry={entry("connection-row")} />

      <Specimen label="Real data" hint="390 px · contracts/fixtures/connections.ok.json" flush>
        <Preview width={390}>
          <div>
            {REAL_CONNECTIONS.slice(0, 2).map((connection, index) => (
              <ConnectionRow
                key={index}
                connection={connection}
                index={index}
                selected={selected === index}
                onSelect={setSelected}
              />
            ))}
          </div>
        </Preview>
      </Specimen>

      <Grid cols={2}>
        <Specimen label="Punctuality states" hint="known, unknown, cancelled">
          <div className="stack" style={{ gap: "2mm" }}>
            <div className="row" style={{ gap: "2mm", alignItems: "center" }}>
              <StatusDot punctuality={{ kind: "known", delayMin: 4 }} />
              <PunctualityLabel punctuality={{ kind: "known", delayMin: 4 }} />
              <DeltaText minutes={4} />
            </div>
            <div className="row" style={{ gap: "2mm", alignItems: "center" }}>
              <StatusDot punctuality={{ kind: "unknown" }} />
              <PunctualityLabel punctuality={{ kind: "unknown" }} />
              <span className="doc-note">no realtime</span>
            </div>
            <div className="row" style={{ gap: "2mm", alignItems: "center" }}>
              <StatusDot punctuality={{ kind: "unknown" }} />
              <PunctualityLabel punctuality={{ kind: "unknown" }} cancelled />
            </div>
          </div>
        </Specimen>
        <Specimen label="Line badges" hint="mode decides colour and icon">
          <div className="row" style={{ gap: "2mm", flexWrap: "wrap", alignItems: "center" }}>
            <LineBadge line="201" product="Bus" mot="5" icon />
            <LineBadge line="16135" product="Regionalzug" symbol="REG" mot="0" icon />
            <LineBadge line="B250" product="Ersatzbus" mot="5" modeType="17" />
            <LineBadge line="" product="" modeType="99" durationMin={6} icon />
            <LineBadge line="5" product="Seilbahn" mot="6" />
          </div>
          <p className="doc-note" style={{ marginTop: "2mm" }}>
            The badge keeps the line number; the mode only changes colour, icon and spoken label.
          </p>
        </Specimen>
      </Grid>

      <Grid cols={2}>
        <div className="stack">
          <H3>Anatomy</H3>
          <Anatomy
            items={[
              "Departure and arrival, with the delay inline.",
              "Duration and changes, then the line chain.",
              "Selection state: the row is the target, the map follows.",
              "Long names truncate in the middle, never push the time out.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "“On time” only for Punctuality.kind === “known”.",
              "A missing real time says “no realtime”, it never becomes “on time”.",
              "Cancellation is a state of the row, not a separate list.",
            ]}
          />
        </div>
      </Grid>

      <Props
        rows={[
          { prop: "connection", type: "Connection", note: "Domain type, never the EFA wire." },
          { prop: "selected", type: "boolean", note: "Row on the map and row in the list are separate." },
          { prop: "expandableChain", type: "boolean", note: "For favourites and history." },
          { prop: "onSelect", type: "(index) => void", note: "One target per row." },
        ]}
      />
      <DoDont
        dos={["Keep time and duration aligned across rows.", "Use the real fixture data for review."]}
        donts={["Do not add a second tap target inside the row.", "Do not derive delay from delayMin === 0."]}
      />
    </Page>
  );
}

/* --------------------------------------------- Page 14 — result list */

export function ResultsListPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · results"
      title="Result list, paging and states"
      right="list, loading, empty, error"
    >
      <Lead>
        The list owns the three quiet states: loading, no result, EFA unreachable. The last one names
        the reason and offers a retry; it never shows an empty list as if the search had no hits.
      </Lead>
      <ModuleMeta entry={entry("state-panel")} />

      <Grid cols={3}>
        <Specimen label="Loading" hint="ListLoading, skeleton rows">
          <ListLoading label="Loading connections" rows={3} />
        </Specimen>
        <Specimen label="Empty" hint="StatePanel, no hits">
          <StatePanel
            kind="empty"
            title="No connection"
            description="Try a later time or a nearby stop."
          />
        </Specimen>
        <Specimen label="Error" hint="EFA unreachable">
          <StatePanel
            kind="error"
            title="Timetable unavailable"
            description="The EFA server did not answer."
            details="HTTP 503"
            action={{ label: "Try again", onClick: noop }}
          />
        </Specimen>
      </Grid>

      <Shots
        small
        items={[
          { file: "verbindungen-light-de", alt: "List, light" },
          { file: "verbindungen-dark-de", alt: "List, dark", dark: true },
          { file: "details-light-de", alt: "Detail" },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Paging</H3>
          <Bullets
            items={[
              "Earlier and later are two separate searches with a shifted window.",
              "No EFA session, no cursor: each page is reproducible from date and time.",
              "Duplicate trips are appended once.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "A red error is allowed; a silent empty list is not.",
              "The empty state keeps the form usable; it is not a dead end.",
              "Rows stay selectable while the next page loads.",
            ]}
          />
        </div>
      </Grid>
    </Page>
  );
}

/* ------------------------------------------------- Page 15 — detail */

export function DetailPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · detail"
      title="Detail and legs"
      right="axis, nodes, legs"
    >
      <Lead>
        The detail is a vertical trip axis: one node per stop that matters, one band per ride, and a
        separate band for a walk. Platform, transfer wait and notices sit where they happen.
      </Lead>
      <ModuleMeta entry={entry("detail-rail")} />

      <Specimen label="DetailRail" hint="390 px · cropped after the first leg">
        <Preview width={390}>
          <div className="live-frame" style={{ height: "56mm" }}>
            <DetailRail connection={JOURNEY} onClose={noop} />
          </div>
        </Preview>
      </Specimen>

      <Shots
        tiny
        items={[
          { file: "details-light-de", alt: "Detail, light" },
          { file: "details-dark-de", alt: "Detail, dark", dark: true },
          { file: "fahrbegleiter-light-de", alt: "Companion entry" },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Anatomy</H3>
          <Anatomy
            items={[
              "Header: start, target, date, duration and changes.",
              "Axis: nodes for start, transfer and destination; the line band carries colour and number.",
              "Walk: its own band, no line number, no ticket.",
              "Transfer: wait time and platform on the node, not in a footnote.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "The axis is the only place that orders stops; never re-sort by time.",
              "A platform without a name still gets the dot, just no label.",
              "Notices attached to a leg appear inside that leg, not at the top.",
            ]}
          />
        </div>
      </Grid>

      <Props
        rows={[
          { prop: "connection", type: "Connection", note: "The same object as the row." },
          { prop: "focusedLeg", type: "number | null", note: "Highlights the leg the map shows." },
          { prop: "sheetSnap", type: "peek | full", note: "Peek keeps legs non-interactive." },
          { prop: "fare", type: "Fare | null", note: "Opens the fare sheet from the header." },
        ]}
      />
      <DoDont
        dos={["Show the whole journey, including walks.", "Keep the selected leg in sync with the map."]}
        donts={["Do not flatten a transfer into a line.", "Do not put the platform into the leg title."]}
      />
    </Page>
  );
}

/* --------------------------------------------- Page 16 — departures */

export function DeparturesPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · departures"
      title="Departures"
      right="realtime or an honest blank"
    >
      <Lead>
        Departures are grouped by stop and keep the countdown in minutes. EFA puts real time in
        realDateTime; when it is missing, the row says so. A cancelled run stays in the list, marked.
      </Lead>
      <ModuleMeta entry={entry("nearby-departures")} />

      <Specimen label="Real departures" hint="390 px · 25 rows from contracts/fixtures" flush>
        <Preview width={390}>
          <NearbyDepartures departures={REAL_DEPARTURES.slice(0, 4)} singleStop updatedAt={Date.now()} />
        </Preview>
      </Specimen>

      <Shots
        tiny
        items={[
          { file: "abfahrten-light-de", alt: "Departures, light" },
          { file: "umkreis-dark-de", alt: "Radius search, dark", dark: true },
          { file: "fahrtenbuch-light-de", alt: "Journey book" },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Anatomy</H3>
          <Anatomy
            items={[
              "Stop group with distance and walking minutes when it comes from a radius search.",
              "Line badge, destination, planned time and countdown.",
              "State: known delay, unknown real time, cancelled.",
              "Vehicle entry: opens the run on the map.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "Real time lives in realDateTime, not dateTime.rtTime.",
              "A cancelled departure is not removed; it is marked.",
              "Countdown pauses when the tab is hidden; the server cache is 4 s.",
            ]}
          />
        </div>
      </Grid>

      <DoDont
        dos={["Keep the stop name in every row of a radius search.", "Mark sample data as sample data."]}
        donts={["Do not turn an unknown real time into a delay of 0.", "Do not merge two stops into one group."]}
      />
    </Page>
  );
}

/* ----------------------------------------------- Page 17 — messages */

export function MessagesPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · messages"
      title="Messages"
      right="priority, text, one action"
    >
      <Lead>
        Messages carry EFA HTML, so they are sanitised before they reach the DOM. The banner shows
        only what is urgent; the sheet lists everything that is visible, with the source and the
        validity window.
      </Lead>
      <ModuleMeta entry={entry("alert-banner")} />

      <Specimen label="Banner" hint="high and veryHigh only">
        <AlertBanner messages={[EXAMPLE_MESSAGE]} onOpen={noop} />
      </Specimen>

      <Grid cols={2}>
        <Specimen label="Rich text" hint="sanitised EFA HTML">
          <EfaRichText html={EXAMPLE_MESSAGE.html} size="sm" />
        </Specimen>
        <Specimen label="Disclosure" hint="long text, collapsed">
          <div className="stack" style={{ gap: "2mm" }}>
            <Disclosure open>
              <EfaRichText html={EXAMPLE_MESSAGE.html} size="xs" tone="muted" clamp={2} />
            </Disclosure>
            <span className="doc-note">Open state is local; the sheet is the only source of truth.</span>
          </div>
        </Specimen>
      </Grid>

      <Shots
        small
        items={[
          { file: "meldungen-light-de", alt: "Messages, light" },
          { file: "meldungen-dark-de", alt: "Messages, dark", dark: true },
          { file: "abfahrten-dark-de", alt: "Alert in context", dark: true },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Anatomy</H3>
          <Anatomy
            items={[
              "Priority: veryHigh, high, normal; low priorities are hidden.",
              "Subject, line chips and validity; the body is rich text.",
              "One action: open the sheet, or the source link.",
              "Read state lives on the device; there are no accounts.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "No dangerouslySetInnerHTML without sanitize-html.",
              "Links get target=_blank and rel=noopener noreferrer.",
              "Push sends only high and veryHigh, deduplicated by message id.",
            ]}
          />
        </div>
      </Grid>
      <DoDont
        dos={["Keep the source and the date in the sheet.", "Use the rich-text component for every EFA body."]}
        donts={["Do not render raw EFA HTML.", "Do not show low-priority notices in the banner."]}
      />
    </Page>
  );
}

/* ---------------------------------------------------- Page 18 — map */

export function MapPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · map"
      title="Map"
      right="native controls, one stop layer"
    >
      <Lead>
        The map is MapLibre, and its controls are MapLibre's own: zoom, compass and locate. The app
        adds stops, platforms, vehicles and the route; it does not rebuild the controls.
      </Lead>
      <ModuleMeta entry={entry("map-view")} />

      <Shots
        small
        items={[
          { file: "karte-light-de", alt: "Map, light" },
          { file: "karte-dark-de", alt: "Map, dark", dark: true },
          { file: "fahrzeuge-dark-de", alt: "Vehicles, dark", dark: true },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Palette</H3>
          <div className="row" style={{ gap: "1.5mm", flexWrap: "wrap" }}>
            {MAP_COLORS.slice(0, 10).map((token) => (
              <span
                key={token.name}
                title={token.name}
                style={{
                  width: "8mm",
                  height: "8mm",
                  borderRadius: "1.5mm",
                  background: `var(--${token.name})`,
                  border: "1px solid var(--line)",
                }}
              />
            ))}
          </div>
          <Note>
            The map style reads the <Tok>--map-*</Tok> tokens through{" "}
            <Tok>scripts/gen-map-palette.mjs</Tok>. A new token is added in both themes and the
            generated palette is rebuilt.
          </Note>
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "Native NavigationControl and GeolocateControl; no rebuilt buttons.",
              "The camera moves with flyTo (curve 1.42, speed 1.8); no maxDuration.",
              "Sources and layers live in addLayers(), never only in the load handler.",
              "The stop popup is a React tree mounted in a MapLibre popup.",
            ]}
          />
        </div>
      </Grid>

      <Grid cols={2}>
        <div className="stack">
          <H3>Layers, bottom to top</H3>
          <TokenTable
            headers={["Layer", "What", "Interaction"]}
            rows={[
              { token: "stops", value: "Stop dots and labels", use: "Tap opens the popup." },
              { token: "platforms", value: "Platforms of one stop", use: "Read-only." },
              { token: "route", value: "Connection path", use: "Follows the selected row." },
              { token: "vehicles", value: "Live vehicles", use: "Tap opens the run." },
            ]}
          />
        </div>
        <div className="stack">
          <H3>Camera</H3>
          <Note>
            Padding comes from <Tok>map/fitPadding.ts</Tok>; the camera intent comes from{" "}
            <Tok>camera/decision.ts</Tok>. Both are pure and tested without a browser. See ADR 0009.
          </Note>
          <Note>
            On mobile the controls yield to the sheet: <Tok>data-sheet</Tok> moves them up, and the
            attribution stays at the bottom.
          </Note>
        </div>
      </Grid>
      <DoDont
        dos={["Use fitPadding for every camera move.", "Keep the attribution visible."]}
        donts={["Do not add a second location dot.", "Do not set map padding permanently for one flight."]}
      />
    </Page>
  );
}

/* ------------------------------------------------ Page 19 — companion */

export function CompanionPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · companion"
      title="The trip companion"
      right="position stays on the device"
    >
      <Lead>
        The companion follows one trip: next step, the selected leg as a pearl chain, and a compass
        that points to the boarding or alighting stop. The reducer is pure; time and position come
        from outside.
      </Lead>
      <ModuleMeta entry={entry("companion-view")} />

      <Shots
        items={[
          { file: "fahrbegleiter-light-de", alt: "Companion, light" },
          { file: "fahrbegleiter-dark-de", alt: "Companion, dark", dark: true },
          { file: "begleiter-karte-light-de", alt: "Companion on the map" },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Anatomy</H3>
          <Anatomy
            items={[
              "Next step: large time, countdown and “show on map”.",
              "Pearl chain: one node per stop, the live vehicle sits between the last and next stop.",
              "Leg chooser: previous/next and line chips, fixed at the bottom.",
              "Compass: transparent ring over the map, arrow to the focus stop.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "The GPS fix goes through the reducer immediately; time-based events stay on the 25 s tick.",
              "Arrival counts after a 15 s dwell in the target radius.",
              "Geofence radii are hidden: long-press or double-tap the location button.",
              "Position is never stored and never sent; the server knows plan and phase only.",
            ]}
          />
        </div>
      </Grid>

      <Props
        rows={[
          { prop: "plan", type: "CompanionPlan", note: "Legs, stops, radii; created once." },
          { prop: "state", type: "CompanionState", note: "Reducer output; no clock inside." },
          { prop: "onClose", type: "() => void", note: "Leaves the companion; the trip stays." },
          { prop: "onReplan", type: "() => void", note: "Starts a new search after a missed trip." },
        ]}
      />
      <DoDont
        dos={["Keep the next step above the fold.", "Show the reason when the compass has no sensor."]}
        donts={["Do not persist the position.", "Do not close the trip on a single GPS fix at the target."]}
      />
    </Page>
  );
}

/* --------------------------------------------- Page 20 — fares & book */

export function FaresPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · fares and journey book"
      title="Fares and the journey book"
      right="local, no account"
    >
      <Lead>
        Fares come from the ticketing service for one connection; they are a sheet, not a checkout.
        The journey book is local: every completed companion trip is stored once, and badges are
        derived from it.
      </Lead>
      <ModuleMeta entry={entry("detail-rail")} />

      <Shots
        items={[
          { file: "tarife-light-de", alt: "Fares, light" },
          { file: "fahrtenbuch-light-de", alt: "Journey book" },
          { file: "fahrtenbuch-dark-de", alt: "Journey book, dark", dark: true },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Fares</H3>
          <Bullets
            items={[
              "One request per connection and index; the route carries the tariff zones.",
              "Kinds: single, pass, family, day, value card, other.",
              "A failed fare request never blocks the connection.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Journey book</H3>
          <Bullets
            items={[
              "Stored once per plan id under fahrplan:journey.",
              "GPS-first: only a confirmed arrival counts when coordinates exist.",
              "Badges are derived, never stored as a second source.",
            ]}
          />
        </div>
      </Grid>

      <Specimen label="Badge levels" hint="derived from trips, lines, modes, days">
        <div className="row" style={{ gap: "2mm", flexWrap: "wrap" }}>
          <Tag>First trip</Tag>
          <Tag>5 trips</Tag>
          <Tag>10 trips</Tag>
          <Tag>Transfer</Tag>
          <Tag>Train · bus · cable</Tag>
          <Tag>5 lines</Tag>
          <Tag>3 days in a row</Tag>
        </div>
      </Specimen>
      <DoDont
        dos={["Keep fares in a sheet over the detail.", "Keep the journey book in settings."]}
        donts={["Do not add a checkout or an account.", "Do not sync the journey book to the server."]}
      />
    </Page>
  );
}

/* ---------------------------------------------------- Page 21 — PWA */

export function PwaPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Modules · PWA"
      title="PWA and install"
      right="one manifest, every language"
    >
      <Lead>
        The app installs from the timetable page. The manifest is produced per language by a route,
        not by a root file; the service worker shows push messages while the app is closed.
      </Lead>
      <ModuleMeta entry={entry("shell-header")} />

      <Shots
        items={[
          { file: "suche-light-de", alt: "Install strip, light" },
          { file: "suche-dark-de", alt: "Install strip, dark", dark: true },
          { file: "schnellwahl-light-de", alt: "Installed, standalone" },
        ]}
      />

      <Grid cols={2}>
        <div className="stack">
          <H3>Manifest</H3>
          <Bullets
            items={[
              "Exactly one manifest: src/app/[locale]/manifest.webmanifest/route.ts.",
              "start_url is the timetable per language, without query parameters.",
              "scope is /, so the language switch stays inside the app.",
              "The timetable pages must stay static, otherwise the link lands in the body.",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Install and push</H3>
          <Bullets
            items={[
              "The install strip can be dismissed for a week (fahrplan:install-bar).",
              "Push permission is asked together with location on the first start.",
              "Subscriptions live in Upstash Redis; VAPID keys are server-side.",
              "The service worker opens ?messages=1 on a notification tap.",
            ]}
          />
        </div>
      </Grid>

      <Specimen label="Do and do not" hint="installability">
        <DoDont
          dos={["Check Page.getInstallabilityErrors in Chrome.", "Keep the manifest link in the head."]}
          donts={["Do not add src/app/manifest.ts.", "Do not put ?source=pwa into start_url."]}
        />
      </Specimen>
      <Note>
        Rebuild the manifest after a route change; the tests in <Tok>src/app/__tests__/manifest.test.ts</Tok>{" "}
        check the icon sizes, start_url and scope.
      </Note>
    </Page>
  );
}

/* ------------------------------------------------ Page 22 — data flow */

export function DataFlowPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Architecture · data"
      title="Data flow"
      right="wire in, domain out"
    >
      <Lead>
        One direction, seven stations. The EFA wire format never leaves <Tok>src/efa</Tok>; the UI
        consumes domain types only. Every new field is captured as a fixture, mapped, and then used.
      </Lead>

      <div className="pipeline">
        {[
          { title: "EFA", path: "efa.sta.bz.it", text: "XML/JSON wire responses." },
          { title: "Mappers", path: "src/efa/mappers", text: "Wire → domain; fixtures pin quirks." },
          { title: "Domain", path: "src/domain", text: "Pure types and rules." },
          { title: "Cache", path: "src/server/cache", text: "SQLite TTL locally, CDN on Vercel." },
          { title: "Use case", path: "src/server/usecases", text: "One job per request." },
          { title: "Route", path: "src/app/api", text: "Zod in, cachedJson out." },
          { title: "Hooks", path: "src/hooks", text: "React Query, keys include the query." },
          { title: "UI", path: "src/components", text: "Domain types only." },
        ].map((step, index) => (
          <div className="pipeline-step" key={step.title}>
            <span className="pipeline-num">{index + 1}</span>
            <b>{step.title}</b>
            <code className="tok">{step.path}</code>
            <span>{step.text}</span>
          </div>
        ))}
      </div>

      <Grid cols={2}>
        <div className="stack">
          <H3>A real trace</H3>
          <TokenTable
            headers={["Step", "Code", "Output"]}
            rows={[
              { token: "search", value: "GET /api/connections", use: "Zod parses from, to, date, time, options." },
              { token: "map", value: "mapConnections(payload)", use: "Connection[] with Punctuality union." },
              { token: "fetch", value: "useConnections(query)", use: "React Query key = query." },
              { token: "render", value: "ConnectionRow", use: "Times, lines, delay, changes." },
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              "A new EFA field starts as a fixture, never as a guess in code.",
              "Cache headers live in src/lib/http.ts, not in the route.",
              "Route handlers stay thin: Zod → one use case → cachedJson.",
              "Errors become a StatePanel, not an empty list.",
            ]}
          />
        </div>
      </Grid>

      <Callout title="Why the seam is worth it">
        EFA mixes languages, puts real time in different fields per endpoint, and returns empty
        strings for missing platforms. The mapper is the only place that knows this; the component
        never sees a wire field.
      </Callout>
      <Note>
        Tests: mapper and domain rules have unit tests against fixtures; routes have integration
        tests; user flows have Playwright specs.
      </Note>
    </Page>
  );
}
