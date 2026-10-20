"use client";

/** Linien-Badge. Farbe nach Verkehrsmittel, Nummer immer lesbar. */
import { Icon } from "./Icon";
import { motColor, motIcon, motKind, motKindFromModeType, type MotKind } from "./mot";



/**
 * Gattung einer Linie — ausschließlich über EFA-Codes, nie über den Produktnamen.
 * Erst `mode.type` (Trip-Request), dann `motType` (Abfahrten/Haltestellen).
 */
export function motOf(_product: string, mot?: string, modeType?: string): MotKind {
  // Im Trip-Request steht der Verkehrsmittelcode in mode.type, nicht in motType.
  const fromMode = motKindFromModeType(modeType);
  if (fromMode) return fromMode;
  return motKind(mot);
}

export function LineBadge({
  line,
  product,
  mot,
  modeType,
  icon = false,
  durationMin,
}: {
  line: string;
  product: string;
  mot?: string;
  modeType?: string;
  /** Verkehrsmittel-Icon vor der Nummer. */
  icon?: boolean;
  /** Minuten für Fußwege, die keine Liniennummer haben. */
  durationMin?: number;
}) {
  const kind = motOf(product, mot, modeType);
  if (kind === "walk") {
    return (
      // Fußspuren plus Minuten in Kurzform ("5m") — kein Wort, das spart Platz.
      <span
        aria-label={typeof durationMin === "number" ? `Fußweg ${durationMin} Minuten` : "Fußweg"}
        title={typeof durationMin === "number" ? `Fußweg ${durationMin} min` : "Fußweg"}
        className="inline-flex items-center gap-1 rounded-[var(--radius-badge)] px-1.5 py-0.5 text-[12px] font-semibold text-white tabular"
        style={{ background: motColor("walk") }}
      >
        <Icon name="footprints" size={13} className="shrink-0" />
        {typeof durationMin === "number" ? `${durationMin}′` : null}
      </span>
    );
  }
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
