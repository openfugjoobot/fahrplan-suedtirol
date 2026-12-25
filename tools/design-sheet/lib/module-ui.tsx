import type { ReactNode } from "react";
import { CatalogEntry } from "./catalog";
import { Note, Tok, TokenTable } from "./ui";

/** Kopf eines Moduls: Name, Datei, Import, ADR. */
export function ModuleMeta({ entry }: { entry: CatalogEntry }) {
  return (
    <div className="module-meta">
      <span className="module-name">{entry.name}</span>
      <code className="tok">{entry.file.replace("src/", "@/")}</code>
      {entry.adr ? <span className="module-adr">ADR {entry.adr}</span> : null}
      <span className="module-props">{entry.props}</span>
    </div>
  );
}

/** Anatomie als nummerierte Liste. */
export function Anatomy({ items }: { items: ReactNode[] }) {
  return (
    <ol className="anatomy">
      {items.map((item, index) => (
        <li key={index}>
          <span className="anatomy-num">{index + 1}</span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

/** Props-Tabelle (kurz, nicht die vollständige Typdefinition). */
export function Props({
  rows,
}: {
  rows: Array<{ prop: string; type: string; note: string }>;
}) {
  return (
    <TokenTable
      headers={["Prop", "Type", "Note"]}
      rows={rows.map((row) => ({ token: row.prop, value: row.type, use: row.note }))}
    />
  );
}

/** Zwei Spalten: so ja, so nicht. */
export function DoDont({ dos, donts }: { dos: string[]; donts: string[] }) {
  return (
    <div className="dodont">
      <div className="dodont-col dodont-do">
        <p className="dodont-head">Do</p>
        <ul>
          {dos.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <div className="dodont-col dodont-dont">
        <p className="dodont-head">Don’t</p>
        <ul>
          {donts.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Screenshot aus den ausgelieferten Landing-Mockups. */
export function Shot({
  file,
  alt,
  dark = false,
  width,
}: {
  file: string;
  alt: string;
  dark?: boolean;
  width?: string;
}) {
  return (
    <figure className="shot-figure" style={width ? { width } : undefined}>
      <img className={`shot${dark ? " shot-dark" : ""}`} src={`/landing/mockups/${file}.webp`} alt={alt} />
      <figcaption className="shot-cap">{alt}</figcaption>
    </figure>
  );
}

export function Shots({
  items,
  small = false,
  tiny = false,
}: {
  items: Array<{ file: string; alt: string; dark?: boolean }>;
  small?: boolean;
  tiny?: boolean;
}) {
  return (
    <div className={`shot-row${small ? " shot-row-small" : ""}${tiny ? " shot-row-tiny" : ""}`}>
      {items.map((item) => (
        <Shot key={item.file} file={item.file} alt={item.alt} dark={item.dark} />
      ))}
    </div>
  );
}

/** Ein Schritt im Datenfluss. */
export interface PipelineStep {
  title: string;
  path: string;
  text: string;
}

export function Pipeline({ steps }: { steps: PipelineStep[] }) {
  return (
    <div className="pipeline">
      {steps.map((step, index) => (
        <div className="pipeline-step" key={step.title}>
          <span className="pipeline-num">{index + 1}</span>
          <b>{step.title}</b>
          <code className="tok">{step.path}</code>
          <span>{step.text}</span>
        </div>
      ))}
    </div>
  );
}

/** Ein Chip für Zustände und Tags. */
export function Tag({ children, tone = "line" }: { children: ReactNode; tone?: "line" | "brand" }) {
  return <span className={`sheet-tag sheet-tag-${tone}`}>{children}</span>;
}

/** Fußnotenzeile mit Importpfad. */
export function ImportLine({ children }: { children: ReactNode }) {
  return <Note>{children}</Note>;
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="tok">{children}</code>;
}

/**
 * Modulvorschau in der Breite, für die die Komponente gebaut ist.
 *
 * Ohne diese Hülle zog der Druck die Zeile auf die volle A4-Breite (rund
 * 700 px) — mehr als das Doppelte der App. 390 px ist die mobile Ansicht,
 * 420 px die Desktop-Spalte.
 */
export function Preview({
  width = 390,
  children,
}: {
  width?: number;
  children: ReactNode;
}) {
  return (
    <div className="preview" style={{ width: `${width}px` }}>
      {children}
    </div>
  );
}

export { Tok };
