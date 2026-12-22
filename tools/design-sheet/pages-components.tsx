import { useState } from "react";
import { Icon } from "../../src/components/ui/Icon";
import { IconButton } from "../../src/components/ui/IconButton";
import { InputField } from "../../src/components/ui/InputField";
import { LineBadge } from "../../src/components/ui/LineBadge";
import { PunctualityNote, DeltaText } from "../../src/components/ui/PunctualityNote";
import { Spinner } from "../../src/components/ui/Spinner";
import { StatePanel } from "../../src/components/ui/StatePanel";
import { StatusDot, PunctualityLabel } from "../../src/components/ui/StatusDot";
import { Disclosure } from "../../src/components/ui/Disclosure";
import { LUCIDE_ICONS } from "../../src/components/ui/lucide";
import { value } from "./lib/tokens";
import { Bullets, Callout, Grid, H3, Lead, Note, Page, Specimen, SpecimenPair, Tok, TokenTable } from "./lib/ui";

/* ------------------------------------------------------------- Bausteine */

function Num({ n }: { n: number }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: "4.2mm",
        height: "4.2mm",
        borderRadius: "999px",
        background: "var(--brand)",
        color: "var(--on-line)",
        fontSize: 7,
        fontWeight: 700,
        lineHeight: 1,
        flex: "0 0 auto",
      }}
    >
      {n}
    </span>
  );
}

function Anno({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="rule-item" style={{ gridTemplateColumns: "4.2mm 1fr", gap: "2mm" }}>
      <Num n={n} />
      <span>{children}</span>
    </div>
  );
}

function Chip({ children, active = false }: { children: React.ReactNode; active?: boolean }) {
  return (
    <span
      className="inline-flex h-9 items-center rounded-full px-3 text-sm font-semibold"
      style={
        active
          ? { background: "var(--brand)", color: "var(--on-line)" }
          : { border: "1px solid var(--line)", color: "var(--ink)", background: "var(--surface)" }
      }
    >
      {children}
    </span>
  );
}

/* --------------------------------------------------- Page 9 — buttons */

export function ButtonsPage({ n, total }: { n: number; total: number }) {
  const sizes = ["xs", "sm", "md", "lg", "touch", "touchTight"] as const;
  const tones = ["muted", "soft", "brand", "strong", "danger", "none"] as const;
  const icons = ["x", "search", "share-2", "star", "menu", "chevron-right"] as const;
  return (
    <Page n={n} total={total} kicker="Components · actions" title="Buttons and icon buttons" right="one shape per job">
      <Lead>
        Three shapes cover every action: a filled primary, an outlined secondary, and a pill chip. Round
        icon buttons only carry an icon — always with an accessible label. Press feedback is a 3 %
        scale, never a colour flash alone.
      </Lead>
      <SpecimenPair label="Primary · secondary · ghost" hint="40 px, radius-field">
        <div className="row" style={{ flexWrap: "wrap", gap: "2.5mm" }}>
          <span
            className="inline-flex h-10 items-center justify-center rounded-[var(--radius-field)] px-4 text-sm font-semibold"
            style={{ background: "var(--brand)", color: "var(--on-line)" }}
          >
            Search connection
          </span>
          <span
            className="inline-flex h-10 items-center justify-center rounded-[var(--radius-field)] border px-4 text-sm font-semibold"
            style={{ borderColor: "var(--line)", color: "var(--ink)", background: "var(--surface)" }}
          >
            Later
          </span>
          <span
            className="inline-flex h-10 items-center justify-center rounded-[var(--radius-field)] px-4 text-sm font-semibold"
            style={{ color: "var(--brand)", background: "transparent" }}
          >
            Show map
          </span>
          <span
            className="inline-flex h-10 items-center justify-center rounded-[var(--radius-field)] px-4 text-sm font-semibold"
            style={{ background: "var(--line)", color: "var(--ink-muted)" }}
          >
            Disabled
          </span>
        </div>
      </SpecimenPair>

      <SpecimenPair label="Chips · segment" hint="36 px, radius-pill">
        <div className="row" style={{ flexWrap: "wrap", gap: "2mm" }}>
          <Chip active>Bus</Chip>
          <Chip>Train</Chip>
          <Chip>Cable car</Chip>
          <span className="inline-flex h-9 items-center rounded-full px-3 text-sm" style={{ background: "var(--canvas)", border: "1px solid var(--line)" }}>
            <span className="font-semibold" style={{ color: "var(--brand)" }}>
              Fewer changes
            </span>
          </span>
        </div>
      </SpecimenPair>

      <Specimen label="IconButton — six sizes" hint="dashed box = hit area at 36 px">
        <div className="row" style={{ gap: "4mm", alignItems: "flex-end" }}>
          {sizes.map((size, index) => (
            <div key={size} className="stack" style={{ alignItems: "center", gap: "1.5mm" }}>
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: [24, 28, 32, 36, 36, 28][index],
                  height: [24, 28, 32, 36, 36, 28][index],
                  border: "1px dashed var(--border-strong)",
                  borderRadius: 6,
                }}
              >
                <IconButton icon={icons[index] ?? "x"} label={size} size={size} />
              </span>
              <span className="doc-note" style={{ fontSize: 7.5, textAlign: "center" }}>
                {size}
                <br />
                {["24", "28", "32", "36", "44 / 36", "44 / 28"][index]} px
              </span>
            </div>
          ))}
        </div>
      </Specimen>

      <Specimen label="IconButton — six tones" hint="icon colour only, shape stays">
        <div className="row" style={{ gap: "4mm", alignItems: "flex-end" }}>
          {tones.map((tone, index) => (
            <div key={tone} className="stack" style={{ alignItems: "center", gap: "1.5mm" }}>
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: 44,
                  height: 44,
                  border: "1px dashed var(--border-strong)",
                  borderRadius: 8,
                }}
              >
                <IconButton icon={icons[index] ?? "x"} label={tone} tone={tone} size="lg" />
              </span>
              <span className="doc-note" style={{ fontSize: 7.5, textAlign: "center" }}>
                {tone}
                <br />
                {["ink-muted", "ink-muted", "brand", "brand-strong", "ink-muted → delay", "inherit"][index]}
              </span>
            </div>
          ))}
        </div>
      </Specimen>

      <div className="stack">
        <H3>Sizes in use</H3>
        <TokenTable
          rows={[
            { token: "50 px pill", value: "landing CTA", use: "One per page: the main call to action on the landing page." },
            { token: "44 px", value: "touch", use: "Header icons on mobile, rows, anything a thumb has to hit." },
            { token: "40 px", value: "primary", use: "StatePanel action, dialog actions, radius-field." },
            { token: "36 px", value: "chip / icon", use: "Filter chips, back and next, IconButton lg." },
            { token: "28–32 px", value: "dense", use: "Row actions, clear buttons, popover close." },
          ]}
        />
      </div>

      <Grid cols={3}>
        <Callout title="Press">
          <Tok>active:scale-[0.97]</Tok> on compact buttons, <Tok>0.98</Tok> on rows. 160 ms, ease-out.
          The finger gets an answer even when nothing changes on screen.
        </Callout>
        <Callout title="Focus">
          2 px <Tok>--brand</Tok>, offset 2. Text fields show focus as a surface + 1 px inset ring
          instead of a ring around the inner input.
        </Callout>
        <Callout title="No label, no button" tone="warn">
          <Tok>IconButton</Tok> requires <Tok>label</Tok>; it becomes the accessible name. A bare icon
          says nothing.
        </Callout>
      </Grid>
    </Page>
  );
}

/* ---------------------------------------------------- Page 10 — inputs */

function Rail() {
  return (
    <span aria-hidden style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, flex: "0 0 auto" }}>
      <span style={{ width: 8, height: 8, borderRadius: 999, border: "2px solid var(--brand)", background: "var(--surface)" }} />
      <span style={{ width: 2, height: 12, borderRadius: 999, background: "var(--line)" }} />
      <span style={{ width: 8, height: 8, borderRadius: 999, background: "var(--brand)" }} />
    </span>
  );
}

export function InputsPage({ n, total }: { n: number; total: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Page n={n} total={total} kicker="Components · input" title="Fields and the search mask" right="44 px, one rail">
      <Lead>
        One field component, two densities. The full field is 44 px high with a 24 px radius and the
        canvas as its surface; the borderless variant lives inside the search mask and shows focus as a
        thin ring around the whole field.
      </Lead>

      <SpecimenPair label="InputField" hint="default · filled · invalid">
        <div className="stack" style={{ gap: "3mm" }}>
          <InputField placeholder="From station" value="" readOnly />
          <InputField
            value="Bozen, Waltherplatz"
            readOnly
            leading={<Icon name="search" size={15} className="text-[var(--ink-muted)]" />}
            onClear={() => undefined}
          />
          <InputField value="Meran" readOnly invalid />
        </div>
      </SpecimenPair>

      <SpecimenPair label="Bare variant (search mask)" hint="focus = canvas + inset ring">
        <div className="stack" style={{ gap: "2mm" }}>
          <InputField bare placeholder="To station" value="" readOnly />
          <InputField bare value="Brixen, Bahnhof" readOnly leading={<Icon name="map-pin" size={14} className="text-[var(--brand)]" />} />
        </div>
      </SpecimenPair>

      <Specimen label="Search mask anatomy" hint="rail, swap button, GPS action" tight>
        <div
          className="row"
          style={{
            gap: "3mm",
            padding: "3mm",
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-card)",
            background: "var(--surface)",
            boxShadow: "var(--shadow-panel)",
          }}
        >
          <Rail />
          <div className="stack" style={{ flex: 1, minWidth: 0, gap: "1mm" }}>
            <InputField bare value="Bozen" readOnly />
            <div style={{ height: 1, background: "var(--line)" }} />
            <InputField bare value="Meran" readOnly />
          </div>
          <div className="stack" style={{ gap: "2mm" }}>
            <IconButton icon="arrow-up-down" label="Swap" size="sm" tone="soft" />
            <IconButton icon="locate-fixed" label="Use my location" size="sm" tone="brand" />
          </div>
        </div>
        <div className="grid grid-3" style={{ marginTop: "3mm" }}>
          <Anno n={1}>
            <b>Rail</b>: start ring, dashed thread, filled end. It repeats the two endpoints of the
            route on every compact chip.
          </Anno>
          <Anno n={2}>
            <b>Swap</b> sits between the fields on the axis, not beside them: it moves both values.
          </Anno>
          <Anno n={3}>
            <b>GPS</b> is a marked secondary action, never the primary button of the mask.
          </Anno>
        </div>
      </Specimen>

      <Grid cols={2}>
        <div className="stack">
          <H3>Field values</H3>
          <TokenTable
            rows={[
              { token: "height", value: "44 px (h-11)", use: "Both densities: the target stays 44 px." },
              { token: "radius", value: "24 px", use: "Full field; the bare variant uses 10 px." },
              { token: "surface", value: "--canvas", use: "Turns --surface on focus." },
              { token: "border", value: "--line", use: "--brand on focus, --cancel when invalid." },
              { token: "placeholder", value: "--ink-muted", use: "Same tone as secondary text." },
            ]}
          />
        </div>
        <div className="stack">
          <H3>Suggestions</H3>
          <div
            style={{ border: "1px solid var(--line)", borderRadius: "var(--radius-card)", background: "var(--surface)", overflow: "hidden", boxShadow: "var(--shadow-panel)" }}
          >
            {[
              ["Bozen, Waltherplatz", "Bozen", "bus"],
              ["Bozen, Bahnhof", "Bozen", "train"],
            ].map(([name, place, kind], index) => (
              <div
                key={name}
                className="row"
                style={{
                  gap: "2.5mm",
                  padding: "2mm 3mm",
                  borderTop: index === 0 ? "none" : "1px solid var(--line)",
                  background: index === 0 ? "var(--brand-soft)" : "transparent",
                }}
              >
                <Icon name={kind === "train" ? "train-front" : "bus"} size={14} className="text-[var(--ink-muted)]" />
                <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink)" }}>{name}</span>
                  <span style={{ fontSize: 10, color: "var(--ink-muted)" }}>{place}</span>
                </span>
              </div>
            ))}
          </div>
          <Note>
            Station names come from EFA only (<Tok>mainLoc</Tok>, <Tok>STOP_NAME_WITH_PLACE</Tok>). The
            list never translates a place name.
          </Note>
        </div>
      </Grid>

      <div className="stack">
        <H3>Disclosure — the one expand/collapse</H3>
        <div className="card">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="row-between"
            style={{ width: "100%", border: 0, background: "transparent", padding: 0, cursor: "pointer" }}
          >
            <span className="row" style={{ gap: "2mm", color: "var(--delay)", fontSize: 11 }}>
              <Icon name="triangle-alert" size={13} /> 2 notices for this trip
            </span>
            <Icon name="chevron-down" size={16} className="fp-chevron" data-open={open ? "true" : "false"} />
          </button>
          <Disclosure open={open}>
            <p className="doc-p" style={{ paddingTop: "2mm" }}>
              Replacement service between Meran and Lana, all stops. Text arrives as HTML from EFA and
              is sanitised before it is rendered.
            </p>
          </Disclosure>
        </div>
      </div>
    </Page>
  );
}

/* --------------------------------------------- Page 11 — status & feedback */

export function FeedbackPage({ n, total }: { n: number; total: number }) {
  return (
    <Page n={n} total={total} kicker="Components · status" title="Status, loading, empty, error" right="honest, one pattern each">
      <Lead>
        Colour reflects reality: green only for a confirmed on-time arrival, amber for a delay, red for
        a cancellation, grey when there is no realtime data at all. Loading never shows a fake
        percentage; it names what it is doing.
      </Lead>

      <Grid cols={2}>
        <Specimen label="Punctuality" hint="dot · label · note">
          <div className="stack" style={{ gap: "3mm" }}>
            {[
              { text: "On time", punctuality: { kind: "known", delayMin: 0 } as const },
              { text: "+5", punctuality: { kind: "known", delayMin: 5 } as const },
              { text: "No realtime", punctuality: { kind: "unknown" } as const },
            ].map((item) => (
              <div key={item.text} className="row" style={{ gap: "3mm" }}>
                <StatusDot punctuality={item.punctuality} />
                <span style={{ fontSize: 12, fontWeight: 600 }}>
                  <PunctualityLabel punctuality={item.punctuality} />
                </span>
              </div>
            ))}
            <div className="row" style={{ gap: "3mm" }}>
              <span style={{ fontSize: 12 }}>
                <DeltaText minutes={5} />
              </span>
              <span style={{ fontSize: 12 }}>
                <DeltaText minutes={-3} />
              </span>
              <span style={{ fontSize: 12 }}>
                <DeltaText minutes={12} muted />
              </span>
              <span className="doc-note" style={{ fontSize: 8 }}>
                muted = the stop is already behind you
              </span>
            </div>
          </div>
        </Specimen>

        <Specimen label="Loading" hint="spinner · list skeleton">
          <div className="stack" style={{ gap: "4mm" }}>
            <div className="row" style={{ gap: "4mm" }}>
              <Spinner />
              <span className="doc-note">
                <Tok>Spinner</Tok> for an empty surface, decorative only — the text next to it says what
                is happening.
              </span>
            </div>
            <div className="stack" style={{ gap: "1.5mm" }}>
              {[0, 1, 2].map((i) => (
                <div key={i} className="row" style={{ gap: "2mm" }}>
                  <span className="fp-bar" style={{ width: "12mm", height: "3mm", borderRadius: 4, background: "var(--line)", ["--i" as string]: i }} />
                  <span className="fp-bar" style={{ width: "8mm", height: "5mm", borderRadius: 6, background: "var(--line)", ["--i" as string]: i + 1 }} />
                  <span className="fp-bar" style={{ flex: 1, height: "3mm", borderRadius: 4, background: "var(--line)", ["--i" as string]: i + 2 }} />
                </div>
              ))}
            </div>
            <span className="doc-note">
              Skeleton rows keep the geometry of the real row, so nothing jumps when results arrive.
            </span>
          </div>
        </Specimen>
      </Grid>

      <Specimen label="StatePanel" hint="loading · empty · error · shown at 72 %">
        <div className="grid grid-3" style={{ zoom: 0.72 }}>
          <StatePanel
            kind="loading"
            title="Searching connections"
            description="Asking the timetable for departures between Bozen and Meran."
          />
          <StatePanel
            kind="empty"
            title="No connections"
            description="Try a different time or allow one more change."
          />
          <StatePanel
            kind="error"
            title="Timetable not reachable"
            description="The server did not answer. Your last search is still here."
            action={{ label: "Try again", onClick: () => undefined }}
          />
        </div>
      </Specimen>

      <Specimen label="Notice strip" hint="delay colour, one line, chevron">
        <div className="row" style={{ gap: "2mm", color: "var(--delay)", fontSize: 11 }}>
          <Icon name="triangle-alert" size={13} />
          <span>2 notices for this trip</span>
          <Icon name="chevron-down" size={16} style={{ marginLeft: "auto" }} />
        </div>
      </Specimen>

      <div className="grid grid-2">
        <Callout title="One state, one pattern">
          Loading, empty and error always use <Tok>StatePanel</Tok>: circle, title, one sentence,
          optional action, and the technical detail collapsed behind “details”. Screen readers get{" "}
          <Tok>role=&quot;alert&quot;</Tok> for errors and <Tok>role=&quot;status&quot;</Tok> for the rest.
        </Callout>
        <Callout title="Never invent progress" tone="warn">
          No percent bar, no fake ETA. The loading line rotates through honest steps and always shows
          the elapsed seconds — a moving number is the only claim we can back up.
        </Callout>
      </div>
    </Page>
  );
}

/* ------------------------------------------------------ Page 12 — rows */

export function RowsPage({ n, total }: { n: number; total: number }) {
  return (
    <Page n={n} total={total} kicker="Components · lists" title="Row anatomy" right="44 px high, one grid">
      <Lead>
        Every list row is a grid: a fixed time block, a stretchable middle, a fixed right column. That
        is why a departure and a connection can appear in the same sheet without moving.
      </Lead>

      <Specimen label="Departure row" hint="stop popover and departure list">
        <div className="row" style={{ gap: "3mm", alignItems: "center" }}>
          <Num n={1} />
          <div style={{ textAlign: "right", width: "17mm" }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700, lineHeight: 1, fontVariantNumeric: "tabular-nums", color: "var(--ink)" }}>
              07:42
            </p>
            <p style={{ margin: "0.6mm 0 0", fontSize: 9, fontWeight: 600, color: "var(--ok)" }}>on time</p>
          </div>
          <Num n={2} />
          <LineBadge line="201" product="Bus" mot="3" icon />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 500, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              Meran, Therme
            </p>
            <p style={{ margin: 0, fontSize: 10, color: "var(--ink-muted)" }}>via Lana, Tscherms</p>
          </div>
          <Num n={3} />
          <span className="doc-note" style={{ fontSize: 9 }}>
            platform
            <br />
            <b style={{ color: "var(--ink)" }}>C</b>
          </span>
          <Num n={4} />
          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--delay)" }}>5 min</span>
        </div>
        <div className="grid grid-4" style={{ marginTop: "3mm" }}>
          <Anno n={1}>
            <b>Time block</b> 64 px, right-aligned, tabular. The second line is the honesty line: on
            time, +N, or the planned time with no realtime.
          </Anno>
          <Anno n={2}>
            <b>Line badge</b> carries the mode colour; the icon before it is optional but never alone.
          </Anno>
          <Anno n={3}>
            <b>Platform</b> is a letter in a separate column — EFA platforms often have no name.
          </Anno>
          <Anno n={4}>
            <b>Countdown</b> changes every minute and is never part of the accessible name.
          </Anno>
        </div>
      </Specimen>

      <Specimen label="Connection row" hint="results list">
        <div className="row" style={{ gap: "3mm" }}>
          <div style={{ width: "15mm" }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>07:42</p>
            <p style={{ margin: "3mm 0 0", fontSize: 15, fontWeight: 700, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>08:31</p>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row" style={{ gap: "1.2mm", flexWrap: "wrap" }}>
              <LineBadge line="201" product="Bus" mot="3" icon />
              <LineBadge line="5" product="Bus" mot="3" icon />
              <span className="doc-note" style={{ fontSize: 9 }}>2 changes</span>
            </div>
            <p style={{ margin: "1.5mm 0 0", fontSize: 11, color: "var(--ink)" }}>via Meran, Lana</p>
            <p style={{ margin: 0, fontSize: 10, color: "var(--ink-muted)" }}>
              49 min · arrives 08:31 · +3 on the second leg
            </p>
          </div>
          <Icon name="chevron-right" size={16} className="text-[var(--ink-muted)]" />
        </div>
      </Specimen>

      <Grid cols={2}>
        <Specimen label="Message row" hint="read · unread">
          <div className="stack" style={{ gap: 0 }}>
            <div className="row" style={{ gap: "2.5mm", padding: "2mm 0", borderBottom: "1px solid var(--line)" }}>
              <span className="legend-dot" style={{ background: "var(--brand)" }} />
              <span style={{ flex: 1, fontSize: 11, fontWeight: 600 }}>Replacement service Meran–Lana</span>
              <span className="doc-note" style={{ fontSize: 8 }}>2 h</span>
            </div>
            <div className="row" style={{ gap: "2.5mm", padding: "2mm 0" }}>
              <span className="legend-dot" style={{ background: "transparent", border: "1px solid var(--line)" }} />
              <span style={{ flex: 1, fontSize: 11, color: "var(--ink-muted)" }}>Timetable change from Monday</span>
              <span className="doc-note" style={{ fontSize: 8 }}>3 d</span>
            </div>
          </div>
        </Specimen>

        <Specimen label="Empty trip card" hint="no leg data">
          <div
            className="stack"
            style={{ gap: "1.5mm", alignItems: "center", textAlign: "center", padding: "2mm", border: "1px dashed var(--line)", borderRadius: "var(--radius-card)" }}
          >
            <Icon name="route" size={18} className="text-[var(--ink-muted)]" />
            <p className="doc-note" style={{ maxWidth: "52mm" }}>
              This leg has no stop list. The timetable only knows the line and the times.
            </p>
          </div>
        </Specimen>
      </Grid>

      <Grid cols={2}>
        <Specimen label="Trip rail" hint="detail view, vertical axis">
          <div className="row" style={{ gap: "3mm", alignItems: "stretch" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingTop: "1mm" }}>
              <span style={{ width: "3.2mm", height: "3.2mm", borderRadius: 999, border: "1.5px solid var(--brand)", background: "var(--surface)" }} />
              <span style={{ width: "0.6mm", flex: 1, minHeight: "10mm", background: "var(--line)" }} />
              <span style={{ width: "2.4mm", height: "2.4mm", borderRadius: 999, background: "var(--line-walk)" }} />
              <span style={{ width: "0.6mm", flex: 1, minHeight: "8mm", background: "var(--line)", backgroundImage: "repeating-linear-gradient(to bottom, var(--line) 0 2px, transparent 2px 4px)" }} />
              <span style={{ width: "3.2mm", height: "3.2mm", borderRadius: 999, background: "var(--brand)" }} />
            </div>
            <div className="stack" style={{ gap: "3mm", flex: 1 }}>
              <div>
                <p style={{ margin: 0, fontSize: 10.5, fontWeight: 600 }}>Bozen, Waltherplatz</p>
                <p className="doc-note" style={{ fontSize: 8 }}>departure 07:42 · platform A</p>
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 10.5, fontWeight: 600 }}>Meran, Theaterplatz</p>
                <p className="doc-note" style={{ fontSize: 8 }}>walk 4 min · no realtime</p>
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 10.5, fontWeight: 600 }}>Lana, Busbahnhof</p>
                <p className="doc-note" style={{ fontSize: 8 }}>arrival 08:31</p>
              </div>
            </div>
          </div>
        </Specimen>

        <Specimen label="Journey book row" hint="saved trip, deletable">
          <div className="stack" style={{ gap: "2mm" }}>
            <div className="row" style={{ gap: "2.5mm" }}>
              <span className="doc-note" style={{ fontSize: 9, width: "14mm" }}>12.12.</span>
              <span style={{ flex: 1, fontSize: 10.5, fontWeight: 600 }}>Bozen → Meran</span>
              <IconButton icon="book" label="Open" size="sm" tone="soft" />
              <IconButton icon="x" label="Remove" size="sm" tone="danger" />
            </div>
            <div className="row" style={{ gap: "1.5mm", flexWrap: "wrap" }}>
              <LineBadge line="201" product="Bus" mot="3" icon />
              <span className="doc-note" style={{ fontSize: 8 }}>07:42 → 08:31 · 49 min</span>
            </div>
          </div>
        </Specimen>
      </Grid>

      <Note>
        Row height stays 44 px including padding — the same target as a button. Rows are buttons, so
        tapping anywhere in the row opens it; dragging is reserved for the sheet around them.
      </Note>

      <div className="stack">
        <H3>Which component for which list</H3>
        <TokenTable
          headers={["List", "Component", "Used for"]}
          rows={[
            { token: "departures", value: "DepartureRow", use: "Stop popover, nearby list, stop view. Compact variant in the popover." },
            { token: "results", value: "ConnectionRow", use: "Search results, favourites, history. Leg chain wraps, never truncates the line." },
            { token: "detail", value: "DetailRail", use: "Trip detail: vertical axis with nodes and legs." },
            { token: "messages", value: "MessageRow", use: "Read state via dot and weight, never via colour alone." },
            { token: "journey book", value: "JourneyDoneCard", use: "Saved trip, deletable, no live data." },
          ]}
        />
      </div>
    </Page>
  );
}

/* ------------------------------------------------ Page 13 — surfaces */

export function SurfacesPage({ n, total }: { n: number; total: number }) {
  return (
    <Page n={n} total={total} kicker="Components · surfaces" title="Sheets, header, layers" right="state, not pixels">
      <Lead>
        The app is a map with sheets on it. A sheet is one component with two snap steps on mobile and a
        fixed column on desktop; the same logical state is registered once for the back gesture.
      </Lead>

      <Grid cols={2}>
        <Specimen label="Mobile sheet" hint="peek · full">
          <div className="stack" style={{ gap: "3mm" }}>
            {[
              { title: "peek", height: "34mm", body: "handle · title · first row" },
              { title: "full", height: "64mm", body: "handle · title · scrollable body · fixed footer" },
            ].map((step) => (
              <div key={step.title} style={{ position: "relative", height: step.height, border: "1px solid var(--line)", borderTopLeftRadius: 18, borderTopRightRadius: 18, background: "var(--surface)", boxShadow: "var(--shadow-sheet)", overflow: "hidden" }}>
                <div style={{ display: "flex", justifyContent: "center", paddingTop: "2mm" }}>
                  <span style={{ width: "9mm", height: "1.2mm", borderRadius: 999, background: "var(--line)" }} />
                </div>
                <p style={{ margin: "2mm 3mm 0", fontSize: 10, fontWeight: 700 }}>{step.title}</p>
                <p style={{ margin: "1mm 3mm 0", fontSize: 8.5, color: "var(--ink-muted)" }}>{step.body}</p>
              </div>
            ))}
          </div>
        </Specimen>

        <div className="stack">
          <H3>Sheet anatomy</H3>
          <TokenTable
            rows={[
              { token: "handle", value: "36 × 4 px", use: "Grows to 1.15 on drag, turns --brand-light." },
              { token: "radius", value: value("--radius-sheet"), use: "Top corners only; the bottom sits 8 px off the edge." },
              { token: "shadow", value: "--shadow-sheet", use: "The sheet draws its own radius and shadow — the wrapper does not." },
              { token: "head", value: "own touch-action", use: "Vertical drag belongs to the sheet, not the scroll area." },
              { token: "footer", value: "fixed", use: "Leg selector, actions: never scrolls away." },
              { token: "exit", value: "--motion-base", use: "Kept in the tree for the fade-out, then hidden." },
            ]}
          />
        </div>
      </Grid>

      <Grid cols={2}>
        <Specimen label="Header" hint="52 / 56 px">
          <div className="row" style={{ gap: "2.5mm", padding: "2mm 3mm", borderBottom: "1px solid var(--line)", background: "var(--surface)" }}>
            <Icon name="menu" size={18} />
            <span style={{ fontFamily: "var(--font-display)", fontSize: 15, fontWeight: 700, letterSpacing: "-0.02em" }}>
              fahrplan<span style={{ color: "var(--line)" }}>·</span>südtirol
            </span>
            <span style={{ marginLeft: "auto" }} className="row">
              <IconButton icon="megaphone" label="Messages" size="touch" tone="soft" />
              <IconButton icon="compass" label="Companion" size="touch" tone="brand" />
              <IconButton icon="settings-2" label="Settings" size="touch" tone="muted" />
            </span>
          </div>
        </Specimen>

        <div className="stack">
          <H3>Back stack</H3>
          <Note>Each open layer pushes one history entry with the same URL; back closes the top layer.</Note>
          <Bullets
            items={[
              <><b>Layers:</b> fares, messages, compass, companion, time/filter, detail, results, quick select, stop popup, vehicle popup, settings, journey book.</>,
              <><b>Not layers:</b> sheet step peek/full, exit animation, the active route on the map.</>,
              <>Register the logical state (<Tok>useBackLayer</Tok>), never the rendered surface — mobile and desktop share it.</>,
            ]}
          />
        </div>
      </Grid>

      <Grid cols={2}>
        <Specimen label="Dialog" hint="scrim · card · heading focus">
          <div style={{ position: "relative", height: "36mm", borderRadius: "var(--radius-card)", background: "var(--scrim)", overflow: "hidden" }}>
            <div
              style={{
                position: "absolute",
                left: "8mm",
                right: "8mm",
                top: "5mm",
                borderRadius: "var(--radius-sheet)",
                background: "var(--surface)",
                boxShadow: "var(--shadow-sheet)",
                padding: "3mm",
              }}
            >
              <div className="row-between">
                <p style={{ margin: 0, fontSize: 11, fontWeight: 700 }}>Settings</p>
                <IconButton icon="x" label="Close" size="sm" tone="muted" />
              </div>
              <p className="doc-note" style={{ fontSize: 8, marginTop: "1.5mm" }}>
                Theme, text size, language, notifications. Focus starts on the heading.
              </p>
            </div>
          </div>
        </Specimen>

        <Specimen label="Layer stack" hint="one history entry per layer">
          <div className="stack" style={{ gap: "0" }}>
            {[
              ["results", "top layer: back closes it"],
              ["detail", "opened from a row"],
              ["fares", "opens over the detail"],
            ].map(([name, note], index) => (
              <div
                key={name}
                className="row"
                style={{
                  gap: "2.5mm",
                  padding: "2mm 2.5mm",
                  marginLeft: `${index * 3}mm`,
                  border: "1px solid var(--line)",
                  borderRadius: "var(--radius-field)",
                  background: index === 0 ? "var(--brand-soft)" : "var(--surface)",
                }}
              >
                <span className="doc-note" style={{ fontSize: 8, width: "4mm" }}>{index + 1}</span>
                <span style={{ fontSize: 10, fontWeight: 600 }}>{name}</span>
                <span className="doc-note" style={{ fontSize: 8 }}>{note}</span>
              </div>
            ))}
          </div>
        </Specimen>
      </Grid>

      <div className="grid grid-3">
        <Callout title="Focus trap">
          <Tok>--scrim</Tok> plus a card with <Tok>--shadow-sheet</Tok>. Focus lands on the heading (not on
          the close button), stays inside the dialog and returns to where it came from.
        </Callout>
        <Callout title="One radius">
          Exactly one element draws radius and shadow. Two of them created a double shadow in dark mode.
        </Callout>
        <Callout title="No banner bar" tone="warn">
          The companion has no strip under the header and no giant button; it replaces the search column
          or the mobile sheet.
        </Callout>
      </div>
    </Page>
  );
}

/* ------------------------------------------------------- Page 14 — map */

function Marker({ kind }: { kind: "stop" | "stop-muted" | "user" | "start" | "end" | "vehicle" }) {
  if (kind === "user") {
    return (
      <span style={{ display: "inline-flex", width: 18, height: 18, borderRadius: 999, background: "var(--brand)", border: "3px solid var(--surface)", boxShadow: "0 0 0 1.5px var(--brand-strong)" }} />
    );
  }
  if (kind === "vehicle") {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 20, height: 20, borderRadius: 6, background: "var(--line-train)", color: "var(--on-line)" }}>
        <Icon name="train-front" size={12} />
      </span>
    );
  }
  if (kind === "start" || kind === "end") {
    return (
      <span
        style={{
          display: "inline-flex",
          width: 14,
          height: 14,
          borderRadius: 999,
          background: kind === "end" ? "var(--brand)" : "var(--map-pin-surface)",
          border: `2px solid var(--brand)`,
        }}
      />
    );
  }
  return (
    <span
      style={{
        display: "inline-flex",
        width: 11,
        height: 11,
        borderRadius: 999,
        background: kind === "stop" ? "var(--map-stop)" : "var(--map-stop-muted)",
        border: "2px solid var(--map-pin-stroke)",
        opacity: kind === "stop-muted" ? 0.75 : 1,
      }}
    />
  );
}

export function MapPage({ n, total }: { n: number; total: number }) {
  return (
    <Page n={n} total={total} kicker="Components · map" title="Map UI" right="markers, popups, modes">
      <Lead>
        The map is MapLibre on the app&apos;s own palette. Stops are points, not labels; a tap hits a
        point and the app reports what was hit through <Tok>window.__hit</Tok> — the DOM has no stop
        nodes to query.
      </Lead>

      <Grid cols={2}>
        <Specimen label="Markers" hint="stop · muted · own position · vehicle">
          <div className="stack" style={{ gap: "2.5mm" }}>
            {[
              ["stop", "Active stop: brand blue, white ring."],
              ["stop-muted", "Inactive stop, additionally reduced in opacity."],
              ["start", "Start of a route: light core, brand ring."],
              ["end", "End of a route: filled brand."],
              ["user", "Own position: filled core, pulsing ring 2.6 s."],
              ["vehicle", "Vehicle: line colour, mode icon, never a dot."],
            ].map(([kind, text]) => (
              <div key={kind} className="row" style={{ gap: "3mm" }}>
                <span style={{ width: "8mm", display: "inline-flex", justifyContent: "center" }}>
                  <Marker kind={kind as "stop"} />
                </span>
                <span className="doc-note" style={{ fontSize: 9 }}>
                  <b style={{ color: "var(--ink)" }}>{kind}</b> — {text}
                </span>
              </div>
            ))}
          </div>
        </Specimen>

        <Specimen label="Stop popup" hint="compact header, departures, actions">
          <div style={{ border: "1px solid var(--line)", borderRadius: "var(--radius-card)", background: "var(--surface)", boxShadow: "var(--shadow-panel)", overflow: "hidden" }}>
            <div className="row" style={{ gap: "2mm", padding: "2mm 2.5mm" }}>
              <Icon name="map-pin" size={13} className="text-[var(--brand)]" />
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 11, fontWeight: 600, lineHeight: 1.15 }}>Waltherplatz</p>
                <p style={{ margin: 0, fontSize: 9, color: "var(--ink-muted)", lineHeight: 1.15 }}>Bozen</p>
              </div>
              <span className="row" style={{ marginLeft: "auto", gap: "1mm" }}>
                <Icon name="bus" size={12} className="text-[var(--ink-muted)]" />
                <Icon name="train-front" size={12} className="text-[var(--ink-muted)]" />
              </span>
            </div>
            <div style={{ borderTop: "1px solid var(--line)" }}>
              {[
                ["201", "07:42", "Meran, Therme"],
                ["10A", "07:45", "Bozen, Bahnhof"],
              ].map(([line, time, dest]) => (
                <div key={line} className="row" style={{ gap: "2mm", padding: "1.5mm 2.5mm", borderTop: line === "201" ? "none" : "1px solid var(--line)" }}>
                  <LineBadge line={line} product="Bus" mot="3" compact />
                  <span style={{ fontSize: 10, fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{time}</span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 9.5, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{dest}</span>
                </div>
              ))}
            </div>
            <div className="row" style={{ gap: "2mm", padding: "2mm 2.5mm", borderTop: "1px solid var(--line)" }}>
              <span className="inline-flex h-9 flex-1 items-center justify-center rounded-full border text-sm font-semibold" style={{ borderColor: "var(--line)", fontSize: 10 }}>Set start</span>
              <span className="inline-flex h-9 flex-1 items-center justify-center rounded-full text-sm font-semibold" style={{ background: "var(--brand)", color: "var(--on-line)", fontSize: 10 }}>Set destination</span>
            </div>
          </div>
        </Specimen>
      </Grid>

      <Grid cols={3}>
        <div className="card">
          <H3>Map mode</H3>
          <div className="row" style={{ gap: "2mm" }}>
            <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, borderRadius: 999, border: "1px solid var(--line)", background: "var(--surface)" }}>
              <Icon name="compass" size={17} className="text-[var(--brand)]" />
            </span>
            <p className="doc-note" style={{ fontSize: 9 }}>
              One button cycles <b>north → heading → free</b>. In north and heading the gesture rotation
              is locked; in free the needle shows the rotated map instead.
            </p>
          </div>
        </div>
        <div className="card">
          <H3>Geofence</H3>
          <p className="doc-note" style={{ fontSize: 9 }}>
            <span className="legend-dot" style={{ background: "var(--map-geofence)" }} /> on the way,{" "}
            <span className="legend-dot" style={{ background: "var(--map-geofence-active)" }} /> inside.
            Hidden by default: long-press (550 ms) or double-tap the location button.
          </p>
        </div>
        <div className="card">
          <H3>Compass ring</H3>
          <p className="doc-note" style={{ fontSize: 9 }}>
            Large, transparent, <Tok>pointer-events-none</Tok>; cardinal letters on the ring and a short
            arrow to the focus stop. It has no centre dot — the map marker shows the position.
          </p>
        </div>
      </Grid>

      <Grid cols={2}>
        <div className="stack">
          <H3>Theme to map style</H3>
          <TokenTable
            headers={["Theme", "Style", "Note"]}
            rows={[
              { token: "light", value: "standard", use: "Theme switch sets data-theme=light." },
              { token: "dark", value: "contrast", use: "Dark basemap, labels stay readable." },
              { token: "satellite", value: "satellite", use: "Stays satellite in both themes." },
              { token: "rotation", value: "north/heading/free", use: "Session only, never stored." },
            ]}
          />
        </div>
        <div className="stack">
          <H3>Data and assets</H3>
          <TokenTable
            headers={["Asset", "Source", "Use"]}
            rows={[
              { token: "tiles", value: "protomaps", use: "api.protomaps.com, vector tiles." },
              { token: "glyphs", value: "openmaptiles", use: "Map labels and POI icons." },
              { token: "satellite", value: "arcgis", use: "Aerial imagery only in satellite mode." },
              { token: "stops", value: "EFA", use: "Same entities as the list, no second source." },
            ]}
          />
        </div>
      </Grid>

      <Grid cols={2}>
        <div className="stack" style={{ gap: "1.5mm" }}>
          <img
            className="shot"
            src="/landing/mockups/karte-light-de.webp"
            alt="Map, light theme"
            style={{ height: "58mm", objectFit: "cover", objectPosition: "center 38%" }}
          />
          <p className="doc-note" style={{ fontSize: 8 }}>Light: standard basemap, brand-blue stops</p>
        </div>
        <div className="stack" style={{ gap: "1.5mm" }}>
          <img
            className="shot shot-dark"
            src="/landing/mockups/karte-dark-de.webp"
            alt="Map, dark theme"
            style={{ height: "58mm", objectFit: "cover", objectPosition: "center 38%" }}
          />
          <p className="doc-note" style={{ fontSize: 8 }}>Dark: contrast basemap, lighter stops</p>
        </div>
      </Grid>

      <Note>
        Sources and layers live in <Tok>addLayers()</Tok>, not in the <Tok>load</Tok> handler:{" "}
        <Tok>setStyle</Tok> throws them away and <Tok>load</Tok> never fires again. Never bail out with{" "}
        <Tok>if (!map.isStyleLoaded()) return</Tok> — that is how a theme switch during load got lost.
      </Note>
    </Page>
  );
}

/* ------------------------------------------------- Page 15 — companion */

export function CompanionPage({ n, total }: { n: number; total: number }) {
  const legs = [
    { kind: "walk", label: "Walk", sub: "4 min", state: "done" },
    { kind: "bus", label: "201", sub: "12 stops", state: "done" },
    { kind: "walk", label: "Walk", sub: "2 min", state: "now" },
    { kind: "train", label: "R 16734", sub: "3 stops", state: "next" },
    { kind: "cable", label: "160", sub: "1 stop", state: "next" },
  ];
  const dotColor: Record<string, string> = {
    walk: "var(--line-walk)",
    bus: "var(--line-bus)",
    train: "var(--line-train)",
    cable: "var(--line-cable)",
  };
  return (
    <Page n={n} total={total} kicker="Components · companion" title="The trip companion" right="position stays on the device">
      <Lead>
        The companion is a pure reducer: no clock, no fetch, no React. It knows phases — before boarding,
        on the way, arrived — and it never claims to know whether you caught a bus while the app was
        closed.
      </Lead>

      <Grid cols={2}>
        <Specimen label="Leg chain" hint="chosen leg as pearls">
          <div className="stack" style={{ gap: "3mm" }}>
            {legs.map((leg, index) => (
              <div key={index} className="row" style={{ gap: "2.5mm" }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 999,
                    background: leg.state === "done" ? dotColor[leg.kind] : "var(--surface)",
                    border: `2px solid ${dotColor[leg.kind]}`,
                    boxShadow: leg.state === "now" ? "0 0 0 2px var(--brand-soft)" : undefined,
                  }}
                />
                <span style={{ width: "1.5mm", height: "1px", background: "var(--line)" }} />
                <LineBadge
                  line={leg.kind === "walk" ? "" : leg.kind === "train" ? "16734" : leg.label}
                  product={leg.kind === "train" ? "Regionalzug" : "Bus"}
                  symbol={leg.kind === "train" ? "REG" : undefined}
                  modeType={leg.kind === "train" ? "2" : leg.kind === "cable" ? "12" : leg.kind === "walk" ? "99" : "3"}
                  durationMin={leg.kind === "walk" ? 4 : undefined}
                  icon
                />
                <span className="doc-note" style={{ fontSize: 9, flex: 1 }}>
                  {leg.sub}
                </span>
                <span className="doc-note" style={{ fontSize: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  {leg.state}
                </span>
              </div>
            ))}
          </div>
        </Specimen>

        <div className="stack">
          <H3>States</H3>
          <TokenTable
            headers={["Phase", "Value", "Meaning"]}
            rows={[
              { token: "before", value: "planned", use: "Approach announced from the plan, no EFA history." },
              { token: "boarding", value: "in fence", use: "Starts when the position enters the stop fence." },
              { token: "on board", value: "ETA 25 s", use: "Realtime poll every 25 s; position only via the device." },
              { token: "arrived", value: "done", use: "Cleaned up 15 min after arrival, at most after 24 h." },
              { token: "cancelled", value: "cancel", use: "Red chip; no “on time” claim anywhere." },
            ]}
          />
          <Note>
            Every GPS fix goes straight through the reducer with <Tok>positionOnly</Tok>: it updates the
            fence state but never triggers a timed announcement.
          </Note>
        </div>
      </Grid>

      <Grid cols={2}>
        <Specimen label="Fences" hint="stop radius, hidden by default">
          <div className="row" style={{ gap: "4mm", alignItems: "flex-start", justifyContent: "center" }}>
            <div className="stack" style={{ alignItems: "center", gap: "1mm", flex: 1 }}>
              <div
                style={{
                  position: "relative",
                  width: "26mm",
                  height: "26mm",
                  borderRadius: 999,
                  border: "1.5px solid var(--map-geofence)",
                  background: "color-mix(in srgb, var(--map-geofence) 12%, transparent)",
                }}
              >
                <span style={{ position: "absolute", top: "50%", left: "50%", width: "3mm", height: "3mm", marginLeft: "-1.5mm", marginTop: "-1.5mm", borderRadius: 999, background: "var(--map-geofence)" }} />
              </div>
              <p className="doc-note" style={{ fontSize: 8 }}>on the way</p>
            </div>
            <div className="stack" style={{ alignItems: "center", gap: "1mm", flex: 1 }}>
              <div
                style={{
                  position: "relative",
                  width: "26mm",
                  height: "26mm",
                  borderRadius: 999,
                  border: "1.5px solid var(--map-geofence-active)",
                  background: "color-mix(in srgb, var(--map-geofence-active) 18%, transparent)",
                }}
              >
                <span style={{ position: "absolute", top: "50%", left: "50%", width: "3mm", height: "3mm", marginLeft: "-1.5mm", marginTop: "-1.5mm", borderRadius: 999, background: "var(--map-geofence-active)" }} />
              </div>
              <p className="doc-note" style={{ fontSize: 8 }}>inside</p>
            </div>
          </div>
          <p className="doc-note" style={{ fontSize: 8, marginTop: "4mm", textAlign: "center" }}>
            Shown only by long press (550 ms) or double tap on the location button — never by default,
            and never persisted.
          </p>
        </Specimen>

        <Specimen label="Compass ring" hint="cardinal letters, focus arrow">
          <div style={{ position: "relative", height: "58mm", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ position: "absolute", width: "52mm", height: "52mm", borderRadius: 999, border: "1px solid var(--border-strong)" }} />
            {["N", "E", "S", "W"].map((letter, index) => (
              <span
                key={letter}
                style={{
                  position: "absolute",
                  fontSize: 9,
                  fontWeight: 700,
                  color: "var(--ink-muted)",
                  transform: `rotate(${index * 90}deg) translateY(-25mm) rotate(${-index * 90}deg)`,
                }}
              >
                {letter}
              </span>
            ))}
            <div style={{ position: "absolute", top: "50%", left: "50%", width: "1.2mm", height: "16mm", marginLeft: "-0.6mm", marginTop: "-16mm", background: "var(--brand)", borderRadius: 999 }} />
            <div style={{ position: "absolute", top: "50%", left: "50%", width: "3mm", height: "3mm", marginLeft: "-1.5mm", marginTop: "-1.5mm", borderRadius: 999, background: "var(--surface)", border: "1px solid var(--border-strong)" }} />
            <div style={{ position: "absolute", top: "calc(50% + 4mm)", textAlign: "center" }}>
              <p style={{ margin: 0, fontSize: 8, color: "var(--ink)", opacity: 0.82 }}>340 m · Waltherplatz</p>
              <p style={{ margin: 0, fontSize: 7, color: "var(--ink-muted)" }}>Bozen</p>
            </div>
          </div>
        </Specimen>

      </Grid>

      <Specimen label="Companion shell" hint="status, chosen leg, actions">
        <div className="row" style={{ gap: "3mm", alignItems: "flex-start" }}>
          <div className="stack" style={{ flex: 1, gap: "2mm" }}>
            <div className="row-between">
              <p style={{ margin: 0, fontSize: 13, fontWeight: 700 }}>Bozen → Lana</p>
              <div className="row" style={{ gap: "1.5mm" }}>
                <IconButton icon="locate-fixed" label="Location" size="sm" tone="brand" />
                <IconButton icon="map" label="Show on map" size="sm" tone="soft" />
                <IconButton icon="compass" label="Compass" size="sm" tone="soft" />
              </div>
            </div>
            <p className="doc-note" style={{ fontSize: 9 }}>
              On the way · 4 stops to go · arrival 08:31
            </p>
            <div className="row" style={{ gap: "2mm", flexWrap: "wrap" }}>
              <LineBadge line="201" product="Bus" mot="3" icon />
              <span className="doc-note" style={{ fontSize: 9 }}>next: Lana, Busbahnhof</span>
              <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: "var(--ok)" }}>on time</span>
            </div>
          </div>
        </div>
      </Specimen>

      <div className="stack rules-two">
        <H3>Rules that keep it honest</H3>
        <Bullets
          items={[
            <>The server knows the plan and the phase, never the position.</>,
            <>Fences are invisible until asked for — long press 550 ms or double tap, default off, reset by every new plan.</>,
            <>Never join SIRI refs with EFA ids: two namespaces. Progress comes from the EFA history only.</>,
            <>A missed connection is a device verdict; with the app closed the server deliberately says nothing.</>,
            <>New event kinds go into the reducer, <Tok>lib/companionText.ts</Tok> and all three language catalogues.</>,
            <>The map does not follow while the view is closed; the fence keeps running if a plan is active.</>,
          ]}
        />
      </div>
    </Page>
  );
}

/* ------------------------------------------------------- Page 16 — icons */

const ICON_NAMES = Object.keys(LUCIDE_ICONS) as Array<keyof typeof LUCIDE_ICONS>;

export function IconsPage({ n, total }: { n: number; total: number }) {
  return (
    <Page n={n} total={total} kicker="Elements · icon set" title={`${ICON_NAMES.length} icons, one wrapper`} right="lucide · ISC">
      <Lead>
        Icons come from Lucide, imported by <Tok>scripts/import-lucide.mjs</Tok> into{" "}
        <Tok>components/ui/lucide.ts</Tok> — only the ones actually used. Rendering happens through{" "}
        <Tok>components/ui/Icon</Tok>, which sets stroke width, colour and size. There is no second icon
        source.
      </Lead>
      <div className="icon-grid">
        {ICON_NAMES.map((name) => (
          <div key={name} className="icon-cell">
            <Icon name={name} size={15} />
            <span>{name}</span>
          </div>
        ))}
      </div>
      <Specimen label="Mode icons" hint="the only place a mode is drawn">
        <div className="row" style={{ gap: "6mm" }}>
          {[
            ["train-front", "train"],
            ["bus", "bus / replacement"],
            ["cable-car", "cableway"],
            ["footprints", "walk"],
            ["tram-front", "tram (reserved)"],
          ].map(([icon, name]) => (
            <div key={name} className="row" style={{ gap: "2mm" }}>
              <Icon name={icon as "bus"} size={17} />
              <span className="doc-note" style={{ fontSize: 9 }}>{name}</span>
            </div>
          ))}
        </div>
      </Specimen>

      <div className="grid grid-3">
        <Callout title="Sizes">
          12–14 px inside dense rows, 15–17 px in buttons and headers, 18–22 px for empty states. The
          size is the icon&apos;s, the target is the button&apos;s.
        </Callout>
        <Callout title="Colour">
          <Tok>currentColor</Tok> — the icon inherits the text around it. A coloured icon means the
          element is a control, not decoration.
        </Callout>
        <Callout title="Accessibility" tone="warn">
          Decorative icons are <Tok>aria-hidden</Tok>. An icon that carries meaning appears next to a
          visible text or inside a button with <Tok>label</Tok>.
        </Callout>
      </div>
    </Page>
  );
}
