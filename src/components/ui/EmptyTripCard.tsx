"use client";

import { useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";

/**
 * Gemeinsamer leerer Zustand fuer Fahrtbegleiter und Fahrtenbuch: beide
 * fuehren an derselben Stelle in die Verbindungssuche, deshalb teilen sie
 * Layout und Text. Vorbild ist die Karte aus dem Fahrtenbuch.
 */
export function EmptyTripCard({ onPlan }: { onPlan: () => void }) {
  const t = useT();
  return (
    <div className="rounded-[var(--radius-sheet)] border border-dashed border-[var(--line)] bg-[var(--canvas)] px-4 py-5 text-center">
      <p className="text-sm font-semibold text-[var(--ink)]">
        {t("journey.emptyTitle")}
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
        {t("journey.emptyHow")}{" "}
        <span
          role="img"
          aria-label={t("companion.start")}
          className="inline-flex items-center rounded-full bg-[var(--brand-soft)] px-1.5 py-0.5 align-middle text-[var(--brand-strong)]"
        >
          <Icon name="route" size={13} className="shrink-0" />
        </span>
        . {t("journey.emptyBody")}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
        {t("companion.locationHint")} {t("companion.pushHint")}
      </p>
      <button
        type="button"
        onClick={onPlan}
        className="mt-4 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--on-line)] hover:bg-[var(--brand-strong)]"
      >
        <Icon name="search" size={16} />
        {t("journey.emptyPlan")}
      </button>
    </div>
  );
}
