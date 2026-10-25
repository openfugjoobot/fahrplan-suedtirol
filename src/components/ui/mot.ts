import type { IconName } from "./Icon";

/** Verkehrsmittel einer Linie oder Haltestelle — unabhängig von der EFA-Schreibweise. */
export type MotKind = "train" | "bus" | "replacement" | "cableway" | "walk";

const ICONS: Record<MotKind, IconName> = {
  train: "train-front",
  bus: "bus",
  replacement: "bus",
  cableway: "cable-car",
  walk: "footprints",
};

/** Token-Farbe je Gattung (siehe styles/tokens.css). */
const COLORS: Record<MotKind, string> = {
  train: "var(--line-train)",
  bus: "var(--line-bus)",
  replacement: "var(--line-replacement)",
  cableway: "var(--line-cable)",
  walk: "var(--line-walk)",
};

/**
 * Gattung einer Etappe/Linie in einer Regel: Ersatzbus-Code (17) vor dem
 * Verkehrsmittel-Code aus dem Trip-Request (`mode.type`) vor `motType`.
 */
export function motKindForLeg(leg: { code?: string; modeType?: string; mot?: string }): MotKind {
  return motKindFromCode(leg.code) ?? motKindFromModeType(leg.modeType) ?? motKind(leg.mot);
}

export function motIcon(kind: MotKind): IconName {
  return ICONS[kind];
}

export function motColor(kind: MotKind): string {
  return COLORS[kind];
}

/**
 * Eine Haltestelle listet alle Codes, die dort halten. Ausgewertet wird nur
 * der Code, nie der Name; bei mehreren gewinnt Zug über Seilbahn über Bus.
 *
 * Symbol-Codes: 0/1/2 Zug, 3/5/6/7 Bus, 8 Seil-/Zahnradbahn, 11 Sonstige,
 * 12 Seilbahn, 9x Fußweg. `6` ist bei der STA Regionalbus (413, 131, 132 …)
 * und darf nie als Zug zählen.
 */
const CABLE_CODES = new Set([8, 12]);
const TRAIN_CODES = new Set([0, 1, 2]);

function parseCodes(modes: string | undefined): number[] {
  // Number("") ist 0 — leere Einträge dürfen nicht als Zug zählen.
  return String(modes ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map(Number)
    .filter((code) => Number.isFinite(code));
}

/**
 * Eine Linie/Etappe aus dem Trip-Request liefert `mode.type` statt `motType`:
 * 99/100 Fußweg, 0/1/2/6 Zug (6 = Regionalzug!), 3/5/7 Bus, 8/12 Seilbahn.
 * Diese Codes werden **vor** dem Namens-Fallback ausgewertet.
 */
/** EFA-Liniencode 17 = Ersatzbus (Schienenersatzverkehr / Bus-Ersatz). */
const REPLACEMENT_CODE = "17";

/**
 * Gattung aus dem EFA-Liniencode (`mode.code`): 17 ist ein Ersatzbus und
 * bekommt eine eigene Farbe, obwohl mode.type ein normaler Bus (3) ist.
 */
export function motKindFromCode(code: string | undefined): MotKind | null {
  return String(code ?? "").trim() === REPLACEMENT_CODE ? "replacement" : null;
}

export function motKindFromModeType(modeType: string | undefined): MotKind | null {
  const raw = String(modeType ?? "").trim();
  if (raw === "") return null;
  const code = Number(raw);
  if (!Number.isFinite(code)) return null;
  if (code === 99 || code === 100 || (code >= 90 && code < 99)) return "walk";
  if (code === 0 || code === 1 || code === 2 || code === 6) return "train";
  if (code === 8 || code === 11 || code === 12) return "cableway";
  if (code === 3 || code === 5 || code === 7) return "bus";
  return null;
}

/**
 * Zug (`0`/`1`/`2`/`6`) schlägt Seilbahn (`8`/`11`/`12`) schlägt Bus.
 * Fußweg zählt nur, wenn kein anderes Verkehrsmittel dabei ist.
 */
export function motKind(modes: string | undefined): MotKind {
  const codes = parseCodes(modes);
  if (codes.length === 0) return "bus";

  /*
    Ersatzbus allein. Die Abfahrtsliste liefert ihn als einziges `motType` (17,
    z. B. „B250 Bus sostitutivo" in Mals); in der Liste einer Haltestelle steht
    17 dagegen immer NEBEN den Bus-Codes („5,6,7,17") und zaehlt dort weiter
    als Bus. Deshalb nur der Einzelwert — sonst wuerde ein Bahnhof mit Zug und
    Ersatzbus zum Ersatzbus.
  */
  if (codes.length === 1 && codes[0] === Number(REPLACEMENT_CODE)) return "replacement";

  if (codes.some((code) => TRAIN_CODES.has(code) || (code >= 50 && code <= 59))) return "train";
  if (codes.some((code) => CABLE_CODES.has(code))) return "cableway";
  if (codes.some((code) => code >= 90 && code <= 99)) return "walk";
  return "bus";
}

/**
 * Alle Gattungen, die an einer Haltestelle halten — für mehrere Symbole
 * nebeneinander (Bahn, Bus, Seilbahn). `motKind` liefert bewusst nur die
 * stärkste Gattung; hier zählt jede. Reihenfolge: Zug, Seilbahn, Bus, Fußweg.
 */
const STOP_KIND_MATCHERS: Array<{ kind: MotKind; matches: (code: number) => boolean }> = [
  { kind: "train", matches: (code) => TRAIN_CODES.has(code) || (code >= 50 && code <= 59) },
  { kind: "cableway", matches: (code) => CABLE_CODES.has(code) },
  { kind: "bus", matches: (code) => code === 3 || code === 5 || code === 6 || code === 7 },
  { kind: "walk", matches: (code) => code >= 90 && code <= 99 },
];

export function motKinds(modes: string | undefined): MotKind[] {
  const codes = parseCodes(modes);
  return STOP_KIND_MATCHERS.filter(({ matches }) => codes.some(matches)).map(({ kind }) => kind);
}
