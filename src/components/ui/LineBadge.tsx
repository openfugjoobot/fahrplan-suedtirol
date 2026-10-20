"use client";

/** Linien-Badge. Farbe nach Verkehrsmittel, Nummer immer lesbar. */
import { Icon } from "./Icon";
import { motColor, motIcon, motKind, type MotKind } from "./mot";

/**
 * Gattung einer Linie — ausschließlich über den MOT-Code des EFA.
 * Der Produktname ("Bus 131") ist irreführend und bleibt unberücksichtigt.
 */
export function motOf(_product: string, mot?: string): MotKind {
  return motKind(mot);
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
