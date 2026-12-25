import type { ReactNode } from "react";
import { Icon } from "../../src/components/ui/Icon";
import { LineBadge } from "../../src/components/ui/LineBadge";
import { LUCIDE_ICONS } from "../../src/components/ui/lucide";
import { PAGE_META, TOTAL_PAGES } from "./lib/pages";
import {
  BASE_COLORS,
  CONTRAST_PAIRS,
  LINE_COLORS,
  MAP_COLORS,
  STATUS_COLORS,
  colorToken,
  contrast,
  darkValue,
  lightValue,
  value,
} from "./lib/tokens";
import {
  Bullets,
  Callout,
  ColorCard,
  ColorGrid,
  ContrastTable,
  Grid,
  H2,
  H3,
  Lead,
  Note,
  Page,
  Specimen,
  Swatch,
  Tok,
  TokenTable,
} from "./lib/ui";

/* ---------------------------------------------------------------- Cover */

declare const __SHEET_COMMIT__: string;
declare const __SHEET_DATE__: string;

export function Cover({ total }: { total: number }) {
  return (
    <section className="cover">
      <div className="cover-band" />
      <p className="sheet-kicker" style={{ marginTop: "4mm" }}>
        Design system manual · {String(total).padStart(2, "0")} pages
      </p>
      <p className="cover-wordmark" style={{ marginTop: "2mm" }}>
        fahrplan<span className="cover-dot">·</span>südtirol
      </p>
      <p className="cover-sub">Colour, type, form, motion, modules, flows.</p>
      <p className="cover-lead">
        A handbook for building the next screen: what exists, what it is called, which value it has
        in the light and in the dark theme, and where it is used. Colour, form and motion are read
        from <code className="tok">src/styles/tokens.css</code> while the sheet is built. Module
        specimens are the real components with real fixture data; flow pages use the shipped app.
      </p>

      <div style={{ marginTop: "7mm" }}>
        <ColorGrid tokens={[BASE_COLORS[0]!, BASE_COLORS[1]!, BASE_COLORS[6]!, BASE_COLORS[7]!]} cols={4} />
      </div>

      <div style={{ marginTop: "6mm" }}>
        <H3>Contents</H3>
        <ul className="toc">
          {PAGE_META.map((page, index) => (
            <li key={page.id}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <span style={{ marginLeft: 0, color: "var(--ink)" }}>{page.title}</span>
              <span>{page.tag}</span>
            </li>
          ))}
        </ul>
      </div>

      <div style={{ marginTop: "auto" }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
          <div className="stack" style={{ gap: "1mm" }}>
            <p className="doc-note">
              Commit {__SHEET_COMMIT__} · {__SHEET_DATE__} · light and dark theme · print A4
            </p>
            <p className="doc-note">
              Rebuild with <code className="tok">npm run design:sheet</code>; check without PDF with{" "}
              <code className="tok">npm run design:check</code>.
            </p>
          </div>
          <div className="row" style={{ gap: "1.5mm" }}>
            {["--brand", "--brand-strong", "--brand-soft", "--brand-light", "--line-train", "--line-cable", "--delay", "--ok"].map(
              (name) => (
                <span
                  key={name}
                  title={name}
                  style={{
                    display: "block",
                    width: "7mm",
                    height: "7mm",
                    borderRadius: "999px",
                    background: value(name),
                  }}
                />
              ),
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------- Page 2 — base */

export function BaseColorsPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Foundations · colour"
      title="Brand, text and surfaces"
      right="both themes on every card"
    >
      <Lead>
        Thirteen values carry the whole surface. Theme switching is one attribute:{" "}
        <Tok>data-theme=&quot;dark&quot;</Tok> on the root element swaps the same names to the dark
        column. Nothing in a component knows which theme is active.
      </Lead>
      <ColorGrid tokens={BASE_COLORS} cols={3} />
      <div className="grid grid-2">
        <Callout title="Never a literal">
          A colour outside <Tok>tokens.css</Tok> fails review — including <Tok>text-white</Tok> and{" "}
          <Tok>bg-white</Tok>. On a coloured surface the text colour comes from{" "}
          <Tok>--on-line</Tok>, <Tok>--on-delay</Tok> or <Tok>--on-cancel</Tok>, never from a fixed
          white.
        </Callout>
        <Callout title="Both themes or nothing" tone="warn">
          A new token must be defined in <Tok>:root</Tok> and in{" "}
          <Tok>[data-theme=&quot;dark&quot;]</Tok>. Missing the dark value does not fail loudly — the
          light value stays and the element quietly looks wrong in the dark.
        </Callout>
      </div>
      <div className="grid grid-2">
        <div className="stack">
          <H3>How the switch works</H3>
          <pre className="doc-code" style={{ whiteSpace: "pre" }}>{`:root {
  --surface: ${lightValue("--surface")};
  --ink:     ${lightValue("--ink")};
}

[data-theme="dark"] {
  --surface: ${darkValue("--surface")};
  --ink:     ${darkValue("--ink")};
}`}</pre>
          <Note>Same names, other values. No component branches on the theme.</Note>
        </div>
        <div className="stack">
          <H3>What the theme does not touch</H3>
          <Bullets
            items={[
              <>Radii, motion, spacing and type sizes: defined once in the light block.</>,
              <>The map style: it follows the theme through a mutation observer in <Tok>TimetableApp</Tok> (light → standard, dark → contrast, satellite stays satellite).</>,
              <>The chrome colour: <Tok>--chrome-color</Tok> is the brand blue in both themes, so the system bar never seams.</>,
            ]}
          />
        </div>
      </div>
    </Page>
  );
}

/* ----------------------------------------------------- Page 3 — status */

export function StatusPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Foundations · colour"
      title="Status colours and contrast"
      right="ratios computed, not claimed"
    >
      <Lead>
        Status colour answers one question: is this real? Green means confirmed, amber means late,
        red means cancelled or broken, grey means there is no realtime data. The contrast table
        checks every pair a component actually draws.
      </Lead>
      <ColorGrid tokens={STATUS_COLORS} cols={4} />
      <Callout title="Punctuality is a union, not a number">
        “On time” may only be rendered when <Tok>Punctuality.kind === &quot;known&quot;</Tok>. The type
        makes the false statement impossible; never shortcut it with <Tok>delayMin === 0</Tok>. When
        realtime data is missing the UI says so.
      </Callout>
      <ContrastTable pairs={CONTRAST_PAIRS} />
      <Note>
        Ratio = (L1 + 0.05) / (L2 + 0.05) over WCAG relative luminance, computed from the hex values
        above while the sheet is built. 4,5:1 is the floor for text up to 18,66 px and for every badge
        number; 3:1 is the floor for a graphic that only has to be seen, like a map dot.
      </Note>
    </Page>
  );
}

/* ------------------------------------------------------- Page 4 — lines */

export function LineColorsPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Foundations · colour"
      title="Line colours by mode"
      right="badge, map line, detail"
    >
      <Lead>
        One colour per mode, used everywhere the mode appears. In the dark theme the line colours
        turn light — the colour has to fit the ground, not the brand — and{" "}
        <Tok>--on-line</Tok> flips from white to near-black with it.
      </Lead>
      <ColorGrid tokens={LINE_COLORS} cols={4} />
      <H3>Specimens — the real LineBadge</H3>
      <Grid cols={2}>
        <Specimen label="Light" hint="train · bus · cableway · replacement · walk">
          <div className="row" style={{ flexWrap: "wrap", gap: "4mm" }}>
            <LineBadge line="R 16734" product="Regionalzug" symbol="R" icon />
            <LineBadge line="201" product="Bus" mot="3" icon />
            <LineBadge line="160" product="Seilbahn" mot="12" icon />
            <LineBadge line="B250" product="Ersatzbus" code="17" icon />
            <LineBadge line="" product="Fußweg" mot="99" durationMin={7} icon />
          </div>
        </Specimen>
        <Specimen label="Dark" hint="same props, data-theme=dark" dark>
          <div className="row" style={{ flexWrap: "wrap", gap: "4mm" }}>
            <LineBadge line="R 16734" product="Regionalzug" symbol="R" icon />
            <LineBadge line="201" product="Bus" mot="3" icon />
            <LineBadge line="160" product="Seilbahn" mot="12" icon />
            <LineBadge line="B250" product="Ersatzbus" code="17" icon />
            <LineBadge line="" product="Fußweg" mot="99" durationMin={7} icon />
          </div>
        </Specimen>
      </Grid>
      <div className="grid grid-2">
        <div className="stack">
          <H3>Badge geometry</H3>
          <TokenTable
            rows={[
              { token: "height", value: "24 px (h-6)", use: "Compact variant 18 px in map popovers." },
              { token: "min-width", value: "34 px", use: "Keeps two-digit lines aligned." },
              { token: "radius", value: value("--radius-badge"), use: "Slightly rounded, not a pill." },
              { token: "text", value: "--text-xs · 700", use: "Tabular numerals, nowrap." },
              { token: "colour", value: "--on-line", use: "Never white, never --ink." },
            ]}
          />
        </div>
        <div className="stack">
          <H3>EFA code to mode</H3>
          <TokenTable
            rows={[
              { token: "code 17", value: "replacement", use: "Replacement bus, own colour." },
              { token: "mode 0/1/2/6", value: "train", use: "6 is a regional train, never a bus." },
              { token: "mode 3/5/7", value: "bus", use: "Also the fallback when nothing matches." },
              { token: "mode 8/11/12", value: "cableway", use: "Cable car, funicular, rack railway." },
              { token: "mode 90–100", value: "walk", use: "Footpath leg, grey badge." },
            ]}
          />
        </div>
      </div>
      <Grid cols={4}>
        {[
          ["Badge", "filled badge, 24 px"],
          ["Map line", "3 px polyline, white outline"],
          ["Detail axis", "2 px thread between nodes"],
          ["Vehicle popup", "badge in the popup head"],
        ].map(([where, what]) => (
          <div key={where} className="card stack" style={{ gap: "1.5mm" }}>
            <H3>{where}</H3>
            <div style={{ height: "5mm", display: "flex", alignItems: "center" }}>
              {where === "Badge" ? (
                <LineBadge line="201" product="Bus" mot="3" />
              ) : where === "Map line" ? (
                <span style={{ display: "block", width: "100%", height: "1mm", borderRadius: 999, background: "var(--line-bus)", boxShadow: "0 0 0 0.5mm var(--map-line-outline)" }} />
              ) : where === "Detail axis" ? (
                <span style={{ display: "flex", alignItems: "center", gap: "1mm" }}>
                  <span style={{ width: "2mm", height: "2mm", borderRadius: 999, background: "var(--line-bus)" }} />
                  <span style={{ width: "14mm", height: "0.5mm", background: "var(--line-bus)" }} />
                  <span style={{ width: "2mm", height: "2mm", borderRadius: 999, background: "var(--line-bus)" }} />
                </span>
              ) : (
                <LineBadge line="201" product="Bus" mot="3" compact />
              )}
            </div>
            <p className="doc-note" style={{ fontSize: 8 }}>{what}</p>
          </div>
        ))}
      </Grid>
      <div className="grid grid-2">
        <Callout title="Never as text">
          A line colour is a surface. Coloured text uses <Tok>--ink</Tok>, <Tok>--delay</Tok>,{" "}
          <Tok>--cancel</Tok> or <Tok>--ok</Tok>. <Tok>--line-cable</Tok> as body text would fail the
          contrast floor.
        </Callout>
        <Callout title="One colour, three places" tone="warn">
          Badge, map polyline and detail axis share the token. Changing <Tok>--line-train</Tok> changes
          all three at once — that is the point, and also the risk.
        </Callout>
      </div>
    </Page>
  );
}

/* --------------------------------------------------------- Page 5 — map */

export function MapColorsPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Foundations · colour"
      title="Map palette"
      right="light and dark basemap"
    >
      <Lead>
        MapLibre paints in WebGL and cannot read <Tok>var(--x)</Tok>.{" "}
        <Tok>scripts/gen-map-palette.mjs</Tok> reads these tokens at build time and writes them as hex
        into the style palette — <Tok>tokens.css</Tok> stays the single colour source. The map style
        is independent of the app theme; it follows it through a mutation observer.
      </Lead>
      <ColorGrid tokens={MAP_COLORS} cols={4} />
      <div className="grid grid-2" style={{ alignItems: "stretch" }}>
        <Specimen label="The palette at work" hint="land · vegetation · water · roads · label · stop">
          <div
            style={{
              position: "relative",
              height: "42mm",
              borderRadius: "var(--radius-card)",
              background: "var(--map-land)",
              border: "1px solid var(--line)",
              overflow: "hidden",
            }}
          >
            <div style={{ position: "absolute", left: 0, right: 0, top: "27mm", height: "9mm", background: "var(--map-water)" }} />
            <div style={{ position: "absolute", left: 0, right: 0, top: "36mm", height: "12mm", background: "var(--map-vegetation)" }} />
            <div style={{ position: "absolute", left: 0, right: "55%", top: "37mm", height: "11mm", background: "var(--map-vegetation-soft)" }} />
            <div style={{ position: "absolute", left: "-10mm", right: "-10mm", top: "10mm", height: "2.6mm", background: "var(--map-road)", boxShadow: "0 0 0 0.5mm var(--map-road-casing)", transform: "rotate(-3deg)" }} />
            <div style={{ position: "absolute", left: "-10mm", right: "40%", top: "20mm", height: "1.6mm", background: "var(--map-road-major)", boxShadow: "0 0 0 0.4mm var(--map-road-casing)", transform: "rotate(6deg)" }} />
            <div style={{ position: "absolute", left: "8mm", top: "4mm", fontSize: 9, fontWeight: 600, color: "var(--map-label)", textShadow: "0 0 0.8mm var(--map-label-halo), 0 0 0.8mm var(--map-label-halo), 0 0 0.8mm var(--map-label-halo)" }}>
              Bozen
            </div>
            <div style={{ position: "absolute", left: "34mm", top: "27.5mm", fontSize: 6.5, color: "var(--map-waterway-label)", fontStyle: "italic" }}>
              Eisack
            </div>
            <div style={{ position: "absolute", left: "52mm", top: "8.5mm", display: "flex", alignItems: "center", gap: "1.2mm" }}>
              <span style={{ width: "2.4mm", height: "2.4mm", borderRadius: 999, background: "var(--map-stop)", boxShadow: "0 0 0 0.5mm var(--map-pin-stroke)" }} />
              <span style={{ fontSize: 6.5, color: "var(--map-label-muted)" }}>Waltherplatz</span>
            </div>
          </div>
        </Specimen>
        <div className="stack">
          <Callout title="Outline stays light">
            <Tok>--map-line-outline</Tok> and <Tok>--map-pin-stroke</Tok> are white in <b>both</b>{" "}
            themes. They separate a line or stop from the map underneath — also from a dark map.
          </Callout>
          <Callout title="Generated, not committed by hand" tone="warn">
            Change a map token, then run <Tok>npm run gen:map-palette</Tok>. A stale palette file makes
            the map keep the old colour while the rest of the UI changes.
          </Callout>
        </div>
      </div>
    </Page>
  );
}

/* ------------------------------------------------------ Page 6 — type */
function TypeRow({
  family,
  meta,
  size,
  weight,
  lineHeight,
  tracking,
  sample,
}: {
  family: "ui" | "display";
  meta: string;
  size: string;
  weight: number;
  lineHeight: string;
  tracking?: string;
  sample: string;
}) {
  return (
    <div className="type-row">
      <div className="type-meta">
        <b>{meta}</b>
        {size} · {weight} · lh {lineHeight}
        {tracking ? ` · ls ${tracking}` : ""}
      </div>
      <div
        className="type-sample"
        style={{
          fontFamily: family === "display" ? "var(--font-display)" : "var(--font-ui)",
          fontSize: size,
          fontWeight: weight,
          lineHeight,
          letterSpacing: tracking,
        }}
      >
        {sample}
      </div>
    </div>
  );
}

export function TypographyPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Foundations · typography"
      title="Two families, one scale"
      right="rem, never px"
    >
      <Lead>
        Archivo carries text, times and actions; Bricolage Grotesque is for the brand and surface
        headings only. Every size is in <Tok>rem</Tok>, so the in-app text-size setting ({" "}
        <Tok>data-text-size</Tok> = 100 % / 112,5 % / 125 %) scales the whole surface instead of one
        label. All figures use this sheet at 112,5 %, the app default.
      </Lead>

      <Grid cols={2}>
        <div className="card">
          <H3>Archivo · UI</H3>
          <p style={{ margin: 0, fontFamily: "var(--font-ui)", fontSize: "22px", fontWeight: 400 }}>
            Bus 201 nach Meran
          </p>
          <p
            style={{
              margin: "1mm 0 0",
              fontFamily: "var(--font-ui)",
              fontSize: "12px",
              color: "var(--ink-muted)",
            }}
          >
            400 · 500 (targets, labels) · 600 (emphasis) · 700 (times, numbers)
          </p>
        </div>
        <div className="card">
          <H3>Bricolage Grotesque · display</H3>
          <p style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "22px", fontWeight: 700 }}>
            fahrplan·südtirol
          </p>
          <p
            style={{
              margin: "1mm 0 0",
              fontFamily: "var(--font-ui)",
              fontSize: "12px",
              color: "var(--ink-muted)",
            }}
          >
            600 · 700 — brand, landing headings, sheet titles (incl. fare), 404. Never body text.
          </p>
        </div>
      </Grid>

      <div>
        <TypeRow
          family="display"
          meta="display / landing hero"
          size="46px"
          weight={700}
          lineHeight="1.02"
          tracking="-0.03em"
          sample="Südtirol, ohne Umsteigen."
        />
        <TypeRow
          family="display"
          meta="surface heading / .fp-display-title"
          size="1.125rem"
          weight={600}
          lineHeight="1.2"
          tracking="-0.02em"
          sample="Verbindungen und Abfahrten"
        />
        <TypeRow
          family="ui"
          meta="body (--text-md)"
          size="0.9375rem"
          weight={400}
          lineHeight="1.45"
          sample="Abfahrt 07:42, Ankunft 08:31, umsteigefrei."
        />
        <TypeRow
          family="ui"
          meta="row title / --text-sm"
          size="0.8125rem"
          weight={500}
          lineHeight="1.3"
          sample="Bozen, Waltherplatz"
        />
        <TypeRow
          family="ui"
          meta="--text-xs"
          size="0.75rem"
          weight={600}
          lineHeight="1.25"
          sample="Keine Echtzeit · Fahrplanzeit"
        />
        <TypeRow
          family="ui"
          meta="time / tabular"
          size="1rem"
          weight={700}
          lineHeight="1"
          sample="07:42   08:31   +5   −3"
        />
      </div>

      <Grid cols={2}>
        <div className="stack">
          <H3>Role to class</H3>
          <TokenTable
            rows={[
              { token: "brand wordmark", value: "display 700", use: "18.4 px, landing + app" },
              { token: "surface heading", value: "display 600", use: "1.125rem · −0.02em · lh 1.2" },
              { token: "body", value:"--text-md", use: "0.9375rem, lh 1.45 — set on <body>" },
              { token: "row title", value: "--text-sm", use: "0.8125rem, weight 500" },
              { token: "meta / caption", value: "--text-xs", use: "0.75rem, muted, weight 500" },
              { token: "time / badge", value: "--text-xs 700", use: "tabular, leading-none" },
              { token: "section label", value: "0.6875rem 700", use: "uppercase, tracking 0.06em" },
            ]}
          />
        </div>
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              <><b>Numbers get weight, not size.</b> A time is 700 and tabular; it does not grow to shout.</>,
              <><b>One weight per level.</b> 500 is a row title, 600 is emphasis inside a sentence, 700 is data.</>,
              <><b>No letter-spacing on body text.</b> Only uppercase labels get 0.06–0.14em.</>,
              <><b>No font below 0.6875rem.</b> Small caps labels are 11 px, the footer of a sheet 8 px — the sheet is print only.</>,
              <><b>Never a second family.</b> Display is Bricolage via <Tok>.fp-display-title</Tok> (family, −0.02em, 1.2); everything else is Archivo.</>,
            ]}
          />
        </div>
      </Grid>

      <div className="grid grid-2">
        <Callout title="Times are tabular">
          Every time and number sets <Tok>font-variant-numeric: tabular-nums</Tok>. Without it the
          column jumps as the minute changes.
        </Callout>
        <Callout title="Text size setting">
          <Tok>html[data-text-size]</Tok> sets the root size (100 / 112,5 / 125 %). Because spacing
          is rem too, the layout grows with the type and nothing overlaps.
        </Callout>
      </div>
    </Page>
  );
}

/* ------------------------------------------------------ Page 7 — form */

function RadiusSample({ name, value }: { name: string; value: string }) {
  return (
    <div className="stack" style={{ gap: "1.2mm", alignItems: "center" }}>
      <div
        style={{
          width: "16mm",
          height: "10mm",
          background: "var(--brand-soft)",
          border: "1px solid var(--brand)",
          borderRadius: value,
        }}
      />
      <p className="doc-note" style={{ fontSize: 8, textAlign: "center" }}>
        <code className="tok">{name}</code>
        <br />
        {value}
      </p>
    </div>
  );
}

function ShadowSample({ name, shadow, note }: { name: string; shadow: string; note: string }) {
  return (
    <div className="stack" style={{ gap: "1.5mm" }}>
      <div
        style={{
          height: "14mm",
          borderRadius: "var(--radius-card)",
          background: "var(--surface)",
          border: "1px solid var(--line)",
          boxShadow: shadow,
        }}
      />
      <p className="doc-note" style={{ fontSize: 8 }}>
        <code className="tok">{name}</code> — {note}
      </p>
    </div>
  );
}

export function FormPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Foundations · form and space"
      title="Grid, radii, shadows, sizes"
      right="4 px grid, rem based"
    >
      <Lead>
        Spacing is a 4-px grid expressed in rem. Radii and shadows are few and fixed: a field, a
        card, a sheet, a pill, a badge — nothing invents a sixth radius.
      </Lead>

      <div className="stack">
        <H3>Radii</H3>
        <div className="row" style={{ gap: "4mm", alignItems: "flex-start" }}>
          <RadiusSample name="radius-field" value={value("--radius-field")} />
          <RadiusSample name="radius-card" value={value("--radius-card")} />
          <RadiusSample name="radius-sheet" value={value("--radius-sheet")} />
          <RadiusSample name="radius-badge" value={value("--radius-badge")} />
          <RadiusSample name="radius-pill" value="999px" />
          <div style={{ marginLeft: "auto", width: "86mm" }}>
            <TokenTable
              headers={["Radius", "Used on", "Note"]}
              rows={[
                { token: "--radius-field", value: "buttons, rows", use: "12 px" },
                { token: "--radius-card", value: "cards, popovers", use: "14 px" },
                { token: "--radius-sheet", value: "sheets, dialogs", use: "18 px, top corners only" },
                { token: "--radius-badge", value: "line badges", use: "6 px, never a pill" },
                { token: "--radius-pill", value: "chips, pills", use: "999 px" },
              ]}
            />
          </div>
        </div>
      </div>

      <div className="stack">
        <H3>Elevation</H3>
        <div className="grid grid-3">
          <ShadowSample name="shadow-panel" shadow={value("--shadow-panel")} note="popover, card on card" />
          <ShadowSample name="shadow-sheet" shadow={value("--shadow-sheet")} note="sheets, dialogs" />
          <div className="stack" style={{ gap: "1.5mm" }}>
            <div
              style={{
                height: "14mm",
                borderRadius: "var(--radius-card)",
                background: "var(--scrim)",
                border: "1px solid var(--line)",
              }}
            />
            <p className="doc-note" style={{ fontSize: 8 }}>
              <code className="tok">--scrim</code> — under dialogs. Lighter in light mode because the
              contrast is there anyway.
            </p>
          </div>
        </div>
      </div>

      <Grid cols={2}>
        <div className="stack">
          <H3>Spacing scale</H3>
          <div className="row" style={{ gap: "3mm", alignItems: "flex-end" }}>
            {[
              ["--space-1", value("--space-1")],
              ["--space-2", value("--space-2")],
              ["--space-3", value("--space-3")],
              ["4", "1rem"],
              ["6", "1.5rem"],
            ].map(([name, v]) => (
              <div key={name} className="stack" style={{ gap: "1mm", alignItems: "center" }}>
                <div style={{ width: "4mm", height: v, background: "var(--brand)" }} />
                <p className="doc-note" style={{ fontSize: 7.5 }}>
                  {name}
                  <br />
                  {v}
                </p>
              </div>
            ))}
          </div>
          <Note>
            Only three spacing tokens are defined; everything else uses the Tailwind steps, which sit
            on the same 4-px grid.
          </Note>
        </div>
        <div className="stack">
          <H3>Sizes</H3>
          <TokenTable
            rows={[
              { token: "touch target", value: "44 px", use: "Minimum for anything tappable (IconButton touch)." },
              { token: "chip", value: "36 px", use: "Filter and mode chips, back/next in results." },
              { token: "input", value: "44 px", use: "InputField, radius 24 px." },
              { token: "primary button", value: "40 px", use: "StatePanel action, radius-field." },
              { token: "bar", value: `${value("--bar-height")} / ${value("--bar-height-mobile")}`, use: "Header, 56 px desktop and 52 px mobile at 16 px root." },
              { token: "badge", value: "24 / 18 px", use: "LineBadge full and compact." },
            ]}
          />
        </div>
      </Grid>

      <div className="stack">
        <H3>Component heights</H3>
        <div className="stack" style={{ gap: "1.5mm" }}>
          {[
            ["badge", 24],
            ["chip", 36],
            ["button", 40],
            ["field / touch", 44],
            ["header", 56],
          ].map(([name, px]) => (
            <div key={String(name)} className="row" style={{ gap: "3mm" }}>
              <span className="doc-note" style={{ fontSize: 8.5, width: "26mm", flex: "0 0 auto" }}>
                {name}
              </span>
              <span
                style={{
                  display: "block",
                  width: `${Number(px) * 0.55}mm`,
                  height: "4mm",
                  borderRadius: Number(px) === 24 ? 2 : 4,
                  background: "var(--brand-soft)",
                  border: "1px solid var(--brand)",
                }}
              />
              <span className="doc-note" style={{ fontSize: 8.5 }}>{px} px</span>
            </div>
          ))}
        </div>
        <Note>
          Heights in px at the 16-px root. Values written in rem (bar, sheet, radii) grow with the
          text-size setting; fixed pixel targets stay fixed.
        </Note>
      </div>

      <Grid cols={3}>
        <div className="card">
          <H3>Columns</H3>
          <p className="doc-p">
            420 px list · 420 px detail · 420 px fares = 1332 px. Below that the fares take the
            detail slot; maps fill their column and may shrink (<Tok>min-w-0</Tok>).
          </p>
        </div>
        <div className="card">
          <H3>Sheets</H3>
          <p className="doc-p">
            Desktop <Tok>--sheet-max-desktop</Tok> = viewport − 4 rem − 5 rem. Mobile{" "}
            <Tok>--sheet-max-mobile</Tok> = viewport − (bar + 56 px). Full stops under the search
            mask, measured as <Tok>--chrome-top</Tok>.
          </p>
        </div>
        <div className="card">
          <H3>Breakpoints</H3>
          <p className="doc-p">
            <Tok>--breakpoint-mobile: 767px</Tok>; Tailwind <Tok>md:</Tok> starts at 768 px. Desktop
            and mobile share the same state — only the presentation differs.
          </p>
        </div>
      </Grid>
    </Page>
  );
}

/* ----------------------------------------------------- Page 8 — motion */

function curvePath(c1x: number, c1y: number, c2x: number, c2y: number): string {
  const w = 100;
  const h = 100;
  const points: string[] = [];
  for (let i = 0; i <= 40; i += 1) {
    const t = i / 40;
    const mt = 1 - t;
    const x = 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t;
    const y = 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t;
    points.push(`${(x * w).toFixed(1)},${(h - y * h).toFixed(1)}`);
  }
  return `M ${points.join(" L ")}`;
}

function EasingCard({ name, token, bezier }: { name: string; token: string; bezier: [number, number, number, number] }) {
  return (
    <div className="card">
      <H3>{name}</H3>
      <div className="curve-frame">
        <svg viewBox="-6 -6 112 112" width="100%" height="34mm" aria-hidden="true">
          <path d="M 0 100 L 100 100 L 100 0" fill="none" stroke="var(--line)" strokeWidth="1" />
          <path
            d={curvePath(bezier[0], bezier[1], bezier[2], bezier[3])}
            fill="none"
            stroke="var(--brand)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <p className="doc-note" style={{ marginTop: "1.5mm" }}>
        <code className="tok">{token}</code>
        <br />
        {bezier.join(", ")}
      </p>
    </div>
  );
}

export function MotionPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Foundations · motion"
      title="Motion explains state"
      right="three durations, three curves"
    >
      <Lead>
        Motion tells the user that something arrived, changed or was selected. It never decorates.
        Everything stays under 320 ms; sheets get no bounce, because a bounce on a height reads as a
        bug, not as life. With <Tok>prefers-reduced-motion</Tok> every duration drops to almost zero
        and the end states are set explicitly.
      </Lead>

      <Grid cols={3}>
        <div className="card">
          <H3>Durations</H3>
          {[
            ["--motion-fast", value("--motion-fast"), "hover, focus, colour"],
            ["--motion-base", value("--motion-base"), "sheets, nodes, pop"],
            ["--motion-slow", value("--motion-slow"), "rows and axis"],
          ].map(([token, v, use]) => (
            <div key={token} className="stack" style={{ gap: "1mm", marginBottom: "2.5mm" }}>
              <div className="row-between">
                <code className="tok">{token}</code>
                <span className="doc-note" style={{ fontSize: 8 }}>
                  {v} · {use}
                </span>
              </div>
              <div style={{ height: "2mm", background: "var(--line)", borderRadius: "999px" }}>
                <div
                  style={{
                    height: "100%",
                    width: token === "--motion-fast" ? "50%" : token === "--motion-base" ? "83%" : "100%",
                    background: "var(--brand)",
                    borderRadius: "999px",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
        <EasingCard name="Out (default)" token="--ease-out" bezier={[0.2, 0.9, 0.2, 1]} />
        <EasingCard name="Spring (never text)" token="--ease-spring" bezier={[0.22, 1.28, 0.36, 1]} />
      </Grid>

      <Grid cols={2}>
        <EasingCard name="In-out (loops, breathing)" token="--ease-in-out" bezier={[0.4, 0, 0.2, 1]} />
        <div className="stack">
          <H3>Rules</H3>
          <Bullets
            items={[
              <>Animate <b>transform</b> and <b>opacity</b>. Sheet height is the one exception, because its steps come from tokens.</>,
              <>Stagger: 35–40 ms per row, capped at index 6–7. The last row must not still be moving after 600 ms.</>,
              <>Hover and focus are state, not motion — they keep their transition even in reduced motion.</>,
              <>Never start from zero opacity in a list that is already readable (see <Tok>fp-status-swap</Tok>).</>,
            ]}
          />
        </div>
      </Grid>

      <div>
        <H3>Named animations in globals.css</H3>
        <TokenTable
          rows={[
            { token: "fp-fade-up", value: "--motion-slow", use: "List rows entering, 40 ms stagger, cap 7." },
            { token: "fp-row-in", value: "--motion-slow", use: "Departure rows: 4 px from below." },
            { token: "fp-pop", value: "--motion-base", use: "Timeline nodes, 0.95 → 1 scale." },
            { token: "fp-leg-in-left / right", value: "--motion-base", use: "Leg change, 18 px from swipe direction." },
            { token: "fp-mode-in-left / right", value: "--motion-slow", use: "Search mask ↔ quick select, whole card." },
            { token: "fp-sheet-in / out", value: "--motion-base", use: "Sheet entry and exit; exit holds the node, then hides it." },
            { token: "fp-bump", value: "--motion-base", use: "Delay changed: 2 px up and back." },
            { token: "fp-now-dot / fp-user-ping", value: "2.4 / 2.6 s", use: "Loops for realtime and own position." },
            { token: "fp-bar-breathe", value: "1.4 s", use: "Skeleton bars, offset by --i." },
            { token: "fp-axis-grow", value: "--motion-slow", use: "Detail axis draws from the top." },
          ]}
        />
      </div>

      <Grid cols={2}>
        <div className="stack">
          <H3>Animates</H3>
          <Bullets
            items={[
              "A row arrives (4 px from the bottom, staggered)",
              "A sheet opens or closes (opacity, 200 ms)",
              "A leg changes (18 px from the swipe direction)",
              "A value changes (+N bumps 2 px)",
              "A panel expands (0fr → 1fr, no measured height)",
            ]}
          />
        </div>
        <div className="stack">
          <H3>Does not animate</H3>
          <Bullets
            items={[
              "Hover and focus as motion — they only change colour",
              "A height on desktop; the sheet is a fixed column",
              "Anything above 320 ms, or anything that keeps the page busy",
              "A loop on a surface the user is reading",
              "Text scaling, sliding or bouncing",
            ]}
          />
        </div>
      </Grid>
    </Page>
  );
}

/* --------------------------------------------------- Page 9 — icons */

const ICON_NAMES = Object.keys(LUCIDE_ICONS) as Array<keyof typeof LUCIDE_ICONS>;

export function IconsPage({ n, total }: { n: number; total: number }) {
  return (
    <Page
      n={n}
      total={total}
      kicker="Elements · icon set"
      title={`${ICON_NAMES.length} icons, one wrapper`}
      right="lucide · ISC"
    >
      <Lead>
        Icons come from Lucide, imported by <Tok>scripts/import-lucide.mjs</Tok> into{" "}
        <Tok>components/ui/lucide.ts</Tok> — only the ones actually used. Rendering happens through{" "}
        <Tok>components/ui/Icon</Tok>, which sets stroke width, colour and size. There is no second
        icon source.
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
        <div className="row" style={{ gap: "6mm", flexWrap: "wrap" }}>
          {[
            ["train-front", "train"],
            ["bus", "bus / replacement"],
            ["cable-car", "cableway"],
            ["footprints", "walk"],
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
