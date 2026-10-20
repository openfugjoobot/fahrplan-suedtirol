"use client";

/** Linien-Badge. Farbe nach Verkehrsmittel, Nummer immer lesbar. */
import { Icon } from "./Icon";
import { motColor, motIcon, motKind, type MotKind } from "./mot";

/**
 * Gattung einer Linie: der MOT-Code aus dem EFA-Antwort ist maßgeblich,
 * der Produktname dient nur als Rückfallebene.
 */
export function motOf(product: string, mot?: string): MotKind {
  if (mot !== undefined && mot !== "") return motKind(mot);
  const value = product.toLowerCase();
  if (value.includes("seilbahn") || value.includes("funivia") || value.includes("cable")) return "cableway";
  if (value.includes("fuß") || value.includes("fuss") || value.includes("walk")) return "walk";
  if (value.includes("tram") || value.includes("straßenbahn")) return "train";
  if (value.includes("zug") || value.includes("treno") || value.includes("train") || value.includes("regional")) return "train";
  return "bus";
}

export function LineBadge({
  line,
  product,
  mot,
  icon = false,
}: {
  line: string;
  product: string;
  mot?: string;
  /** Verkehrsmittel-Icon vor der Nummer. */
  icon?: boolean;
}) {
  const kind = motOf(product, mot);
  return (
    <span className="inline-flex items-center gap-1">
      {icon ? <Icon name={motIcon(kind)} size={15} className="shrink-0" /> : null}
      <span
        className="inline-grid h-6 min-w-[34px] place-items-center rounded-[var(--radius-badge)] px-1.5 text-[12px] font-extrabold text-white tabular"
        style={{ background: motColor(kind) }}
      >
        {line || "–"}
      </span>
    </span>
  );
}
