import type { ReactNode } from "react";
import {
  colorToken,
  contrast,
  darkValue,
  lightValue,
  readableOn,
  type ColorToken,
  type ContrastPair,
} from "./tokens";

/* --------------------------------------------------------------- Blatt */

export function Page({
  n,
  total,
  kicker,
  title,
  right,
  children,
}: {
  n: number;
  total: number;
  kicker: string;
  title: string;
  right?: string;
  children: ReactNode;
}) {
  return (
    <section className="sheet-page">
      <header className="sheet-head">
        <div>
          <p className="sheet-kicker">{kicker}</p>
          <h1 className="sheet-title">{title}</h1>
        </div>
        {right ? <p className="sheet-head-right">{right}</p> : null}
      </header>
      <div className="sheet-body">{children}</div>
      <footer className="sheet-foot">
        <span>
          fahrplan·südtirol · <strong>design sheet</strong>
        </span>
        <span>
          {String(n).padStart(2, "0")} / {total}
        </span>
      </footer>
    </section>
  );
}

export function Lead({ children }: { children: ReactNode }) {
  return <p className="doc-lead">{children}</p>;
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="doc-h2">{children}</h2>;
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="doc-h3">{children}</h3>;
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="doc-note">{children}</p>;
}

export function Tok({ children }: { children: ReactNode }) {
  return <code className="tok">{children}</code>;
}

export function Grid({
  cols = 2,
  children,
  style,
}: {
  cols?: 2 | 3 | 4 | 5 | 6;
  children: ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`grid grid-${cols}`} style={style}>
      {children}
    </div>
  );
}

export function Callout({
  title,
  tone = "brand",
  children,
}: {
  title: string;
  tone?: "brand" | "warn";
  children: ReactNode;
}) {
  return (
    <div className={`callout${tone === "warn" ? " callout-warn" : ""}`}>
      <strong>{title}</strong>
      <div>{children}</div>
    </div>
  );
}

export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="doc-list">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

/* --------------------------------------------------------------- Farbe */

export function ColorCard({ token }: { token: ColorToken }) {
  const light = token.light || "transparent";
  const dark = token.dark || "transparent";
  return (
    <article className="color-card">
      <div className="color-pair">
        <div
          className="color-half"
          style={{ background: light, color: readableOn(light) }}
          title={`${token.name} · light`}
        >
          <span>light</span>
          <span>{light}</span>
        </div>
        <div
          className="color-half"
          style={{ background: dark, color: readableOn(dark) }}
          title={`${token.name} · dark`}
        >
          <span>dark</span>
          <span>{dark}</span>
        </div>
      </div>
      <div className="color-meta">
        <p className="color-name">{token.name}</p>
        <p className="color-use">{token.use}</p>
      </div>
    </article>
  );
}

export function ColorGrid({ tokens, cols = 3 }: { tokens: ColorToken[]; cols?: 2 | 3 | 4 }) {
  return (
    <Grid cols={cols}>
      {tokens.map((token) => (
        <ColorCard key={token.name} token={token} />
      ))}
    </Grid>
  );
}

function ratio(value: number | null): string {
  return value === null ? "—" : value.toFixed(2);
}

function passes(value: number | null, min: number): boolean {
  return value !== null && value >= min;
}

export function ContrastTable({ pairs }: { pairs: ContrastPair[] }) {
  return (
    <table className="tokens">
      <thead>
        <tr>
          <th style={{ width: "38%" }}>Pair</th>
          <th style={{ width: "13%" }}>Light</th>
          <th style={{ width: "12%" }}>Dark</th>
          <th style={{ width: "9%" }}>Min</th>
          <th>Note</th>
        </tr>
      </thead>
      <tbody>
        {pairs.map((pair) => {
          const lightRatio = contrast(lightValue(pair.fg), lightValue(pair.bg));
          const darkRatio = contrast(darkValue(pair.fg), darkValue(pair.bg));
          return (
            <tr key={pair.label}>
              <td>{pair.label}</td>
              <td className="num mid">
                {ratio(lightRatio)}{" "}
                {passes(lightRatio, pair.min) ? (
                  <span className="chip chip-pass">AA</span>
                ) : (
                  <span className="chip chip-fail">!</span>
                )}
              </td>
              <td className="num mid">
                {ratio(darkRatio)}{" "}
                {passes(darkRatio, pair.min) ? (
                  <span className="chip chip-pass">AA</span>
                ) : (
                  <span className="chip chip-fail">!</span>
                )}
              </td>
              <td className="num mid">{pair.min.toFixed(1)}</td>
              <td style={{ color: "var(--ink-muted)" }}>{pair.note ?? ""}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function TokenTable({
  rows,
  headers = ["Token", "Value", "Use"],
}: {
  rows: Array<{ token: string; value: string; use: string }>;
  headers?: [string, string, string];
}) {
  return (
    <table className="tokens">
      <thead>
        <tr>
          <th style={{ width: "34%" }}>{headers[0]}</th>
          <th style={{ width: "22%" }}>{headers[1]}</th>
          <th>{headers[2]}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.token + row.value}>
            <td>
              <code className="tok">{row.token}</code>
            </td>
            <td className="num">{row.value}</td>
            <td style={{ color: "var(--ink-muted)" }}>{row.use}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* --------------------------------------------------------------- Muster */

export function Specimen({
  label,
  hint,
  children,
  flush = false,
  dark = false,
  tight = false,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  flush?: boolean;
  dark?: boolean;
  tight?: boolean;
}) {
  return (
    <div className={`specimen${dark ? " dark-zone" : ""}`} {...(dark ? { "data-theme": "dark" } : {})}>
      <div className="specimen-label">
        <span>{label}</span>
        {hint ? <span>{hint}</span> : null}
      </div>
      <div className={`specimen-body${flush ? " flush" : tight ? " tight" : ""}`}>{children}</div>
    </div>
  );
}

/** Dasselbe Muster hell und dunkel nebeneinander. */
export function SpecimenPair({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="specimen">
      <div className="specimen-label">
        <span>{label}</span>
        {hint ? <span>{hint}</span> : null}
      </div>
      <div className="specimen-split">
        <div className="specimen-body" style={{ background: "var(--surface)" }}>
          {children}
        </div>
        <div className="specimen-body dark-zone" data-theme="dark">
          {children}
        </div>
      </div>
    </div>
  );
}

/** Ein Farbfeld mit Namen darunter — für Palettenrasen. */
export function Swatch({
  color,
  label,
  height = "13mm",
}: {
  color: string;
  label: string;
  height?: string;
}) {
  return (
    <div className="stack" style={{ gap: "1mm" }}>
      <div
        className="swatch"
        style={{ background: color, height }}
        title={`${label} ${color}`}
      />
      <p className="doc-note" style={{ fontSize: 7.5 }}>
        {label}
      </p>
    </div>
  );
}

export { colorToken };
