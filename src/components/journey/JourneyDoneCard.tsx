"use client";

import { useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { useJourneyLog } from "@/hooks/useJourneyLog";
import { BADGE_META } from "./badgeMeta";

/**
 * Kompakte Bestaetigung im Zielzustand des Fahrtbegleiters: die Fahrt steht
 * im Fahrtenbuch, und falls ein Abzeichen neu dazukam, steht es hier direkt
 * neben der Ankunft. Ohne Eintrag (z. B. Bestandsfahrt vor dem Fahrtenbuch)
 * bleibt die Karte weg.
 */
export function JourneyDoneCard({ planId }: { planId: string }) {
  const t = useT();
  const log = useJourneyLog();
  if (log.totalTrips === 0) return null;

  const unlocked =
    log.lastUnlocked?.planId === planId ? log.lastUnlocked.badges : [];

  return (
    <section
      data-testid="companion-journey"
      aria-label={t("journey.doneTitle")}
      className="rounded-[var(--radius-sheet)] border border-[var(--line)] bg-[var(--surface)] px-4 py-3"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--brand-soft)] text-[var(--brand-strong)]">
          <Icon name="star-filled" size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--ink)]">
            {t("journey.doneAdded")}
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            {t(log.totalTrips === 1 ? "journey.tripsOne" : "journey.tripsMany", {
              count: log.totalTrips,
            })}
          </p>
        </div>
      </div>

      {unlocked.length > 0 ? (
        <div className="mt-2.5 border-t border-[var(--line)] pt-2.5">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
            {t("journey.doneNew")}
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {unlocked.map((id) => (
              <li
                key={id}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2 py-1 text-xs font-semibold text-[var(--brand-strong)]"
              >
                <Icon name={BADGE_META[id].icon} size={13} />
                {t(BADGE_META[id].label)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
