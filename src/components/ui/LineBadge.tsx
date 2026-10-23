"use client";

/** Linien-Badge. Farbe nach Verkehrsmittel, Nummer immer lesbar. */
import { Icon } from "./Icon";
import { cn } from "@/lib/cn";
import { motColor, motIcon, motKind, motKindFromCode, motKindFromModeType, type MotKind } from "./mot";



/**
 * Gattung einer Linie — ausschließlich über EFA-Codes, nie über den Produktnamen.
 * Erst `mode.type` (Trip-Request), dann `motType` (Abfahrten/Haltestellen).
 */
/**
 * Gattungskürzel eines Zuges für die Anzeige: EFA liefert `symbol` ("REG",
 * "RE", "RB", "IC" …) und `product` ("Regionalzug", "Intercity" …). Bevorzugt
 * das Symbol, sonst eine kurze Ableitung aus dem Produkt.
 */
function trainPrefix(symbol: string | undefined, product: string): string | null {
  const raw = (symbol ?? "").trim().toUpperCase();
  if (raw) {
    const map: Record<string, string> = {
      REG: "R",
      REGIO: "R",
      RE: "RE",
      RB: "RB",
      IC: "IC",
      EC: "EC",
      RJ: "RJ",
      S: "S",
      SB: "S",
    };
    return map[raw] ?? (raw.length <= 3 ? raw : raw.slice(0, 3));
  }
  const name = product.toLowerCase();
  if (name.includes("regionalzug")) return "R";
  if (name.includes("regional")) return "R";
  if (name.includes("intercity")) return "IC";
  if (name.includes("eurocity")) return "EC";
  if (name.includes("s-bahn")) return "S";
  return null;
}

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
  symbol,
  code,
  compact = false,
}: {
  line: string;
  product: string;
  /** Gedrängte Höhe/Breite für enge Flächen (Karten-Popover). */
  compact?: boolean;
  /** EFA-Liniensymbol ("REG", "RE", …) für die Gattung vor der Nummer. */
  symbol?: string;
  /** EFA-Liniencode: 17 = Ersatzbus. */
  code?: string;
  mot?: string;
  modeType?: string;
  /** Verkehrsmittel-Icon vor der Nummer. */
  icon?: boolean;
  /** Minuten für Fußwege, die keine Liniennummer haben. */
  durationMin?: number;
}) {
  const kind = motKindFromCode(code) ?? motOf(product, mot, modeType);
  if (kind === "walk") {
    // Fußweg sieht aus wie jede andere Linie: Icon + Badge in gleicher Höhe und
    // gleicher Mindestbreite. Vorher war es ein flacher Kasten ohne Icon und
    // damit in Liste und Details deutlich kleiner als Bus und Bahn.
    return (
      <span className="inline-flex items-center gap-1">
        {icon ? <Icon name={motIcon("walk")} size={compact ? 12 : 15} className="shrink-0" /> : null}
        <span
          aria-label={typeof durationMin === "number" ? `Fußweg ${durationMin} Minuten` : "Fußweg"}
          title={typeof durationMin === "number" ? `Fußweg ${durationMin} min` : "Fußweg"}
          className={cn(
            "inline-flex items-center justify-center gap-1 rounded-[var(--radius-badge)] px-1.5 font-extrabold text-white tabular",
            compact ? "h-[18px] min-w-[26px] text-[11px]" : "h-6 min-w-[34px] text-[12px]",
          )}
          style={{ background: motColor("walk") }}
        >
          {typeof durationMin === "number" ? `${durationMin}′` : null}
        </span>
      </span>
    );
  }
  // Züge tragen ihre Gattung vor der Nummer: "R 17147", "RE 4".
  const prefix = kind === "train" ? trainPrefix(symbol, product) : null;
  return (
    <span className="inline-flex items-center gap-1">
      {icon ? <Icon name={motIcon(kind)} size={compact ? 12 : 15} className="shrink-0" /> : null}
      <span
        // `whitespace-nowrap`: Zugbezeichnungen („R 16734") dürfen nicht
        // umbrechen. Vorher standen Gattung und Nummer untereinander, sobald
        // die Spalte schmal war.
        className={cn(
          "inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[var(--radius-badge)] px-1.5 font-extrabold text-white tabular",
          compact ? "h-[18px] min-w-[26px] text-[11px]" : "h-6 min-w-[34px] text-[12px]",
        )}
        style={{ background: motColor(kind) }}
      >
        {prefix ? <span className="font-semibold opacity-90">{prefix}</span> : null}
        {line || "–"}
      </span>
    </span>
  );
}
