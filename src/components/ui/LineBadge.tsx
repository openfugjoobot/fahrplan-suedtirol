"use client";

/** Linien-Badge. Farbe nach Verkehrsmittel, Nummer immer lesbar. */
import { Icon } from "./Icon";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";
import { shortLine, trainPrefix } from "@/lib/lineLabel";
import { motColor, motIcon, motKindForLeg } from "./mot";



/**
 * Gattung einer Linie — ausschließlich über EFA-Codes, nie über den Produktnamen.
 * Erst `mode.type` (Trip-Request), dann `motType` (Abfahrten/Haltestellen).
 * Die Anzeige der Linie selbst (Kürzung, Zugkürzel) steht in `lib/lineLabel`.
 */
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
  spoken = "full",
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
  /**
   * Wie der Fußweg-Badge vorgelesen wird. Neben einem sichtbaren „Fußweg"
   * nicht noch einmal „Fußweg" ansagen (`none`), und wo die Minuten schon
   * daneben stehen, nur die Dauer (`duration`). Standard: alles (`full`).
   */
  spoken?: "full" | "duration" | "none";
}) {
  const t = useT();
  const kind = motKindForLeg({ code, modeType, mot });
  if (kind === "walk") {
    // Fußweg sieht aus wie jede andere Linie: Icon + Badge in gleicher Höhe und
    // gleicher Mindestbreite. Vorher war es ein flacher Kasten ohne Icon und
    // damit in Liste und Details deutlich kleiner als Bus und Bahn.
    const fullLabel =
      typeof durationMin === "number"
        ? durationMin === 1
          ? t("detail.walkAriaOne")
          : t("detail.walkAria", { min: durationMin })
        : t("map.walk");
    const durationLabel =
      typeof durationMin === "number"
        ? durationMin === 1
          ? t("duration.minutesOne")
          : t("duration.minutesMany", { minutes: durationMin })
        : t("map.walk");
    /*
      „duration" ohne Minuten hätte nur „Fußweg" als Namen — neben dem
      sichtbaren „Fußweg nach …" wäre das wieder doppelt. Dann lieber ganz
      aus dem Accessibility-Tree.
    */
    const hidden = spoken === "none" || (spoken === "duration" && typeof durationMin !== "number");
    return (
      <span className="inline-flex items-center gap-1" aria-hidden={hidden || undefined}>
        {icon ? <Icon name={motIcon("walk")} size={compact ? 12 : 15} className="shrink-0" /> : null}
        <span
          role={hidden ? undefined : "img"}
          aria-label={hidden ? undefined : spoken === "duration" ? durationLabel : fullLabel}
          title={typeof durationMin === "number" ? t("detail.walkTitle", { min: durationMin }) : t("map.walk")}
          className={cn(
            "inline-flex items-center justify-center gap-1 rounded-[var(--radius-badge)] px-1.5 font-bold text-[var(--on-line)] tabular",
            compact ? "h-[18px] min-w-[26px] text-xs" : "h-6 min-w-[34px] text-xs",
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
  /*
    Die Linie wird hier gekürzt (idempotent): Aufrufer dürfen die Rohform
    schicken, egal aus welchem EFA-Endpunkt sie kommt.
  */
  const label = line.trim() ? shortLine(line) : "";
  return (
    <span className="inline-flex items-center gap-1">
      {icon ? <Icon name={motIcon(kind)} size={compact ? 12 : 15} className="shrink-0" /> : null}
      <span
        // `whitespace-nowrap`: Zugbezeichnungen („R 16734") dürfen nicht
        // umbrechen. Vorher standen Gattung und Nummer untereinander, sobald
        // die Spalte schmal war.
        className={cn(
          "inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[var(--radius-badge)] px-1.5 font-bold text-[var(--on-line)] tabular",
          compact ? "h-[18px] min-w-[26px] text-xs" : "h-6 min-w-[34px] text-xs",
        )}
        style={{ background: motColor(kind) }}
      >
        {prefix ? <span className="font-semibold">{prefix}</span> : null}
        {label ? (
          label
        ) : (
          <>
            {/* Leere Kennung: das sichtbare "–" wird sonst als "Strich" vorgelesen. */}
            <span aria-hidden="true">–</span>
            <span className="sr-only">{t("map.unknownLine")}</span>
          </>
        )}
      </span>
    </span>
  );
}
