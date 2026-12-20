"use client";

import { useState } from "react";
import { useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { DragSheet } from "@/components/ui/DragSheet";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { EmptyTripCard } from "@/components/ui/EmptyTripCard";
import { useJourneyLog } from "@/hooks/useJourneyLog";
import {
  BADGE_IDS,
  badgeLevel,
  currentStreak,
  isLevelBadge,
  nextBadgeLevel,
} from "@/domain/journeyLog";
import { removeJourneyPlan } from "@/lib/journeyStorage";
import { localNow } from "@/lib/zone";
import { SHEET_HEAD } from "@/lib/sheetMarkers";
import type { SheetSnap } from "@/lib/sheetGeometry";
import { cn } from "@/lib/cn";
import { BADGE_META } from "./badgeMeta";

/** "2026-12-19" → "19.12.2026" (Sprache egal: reines Zahlenformat). */
function formatDay(day: string): string {
  const [year, month, date] = day.split("-");
  if (!year || !month || !date) return day;
  return `${date}.${month}.${year}`;
}

/**
 * Fahrtenbuch als Sheet wie Meldungen und Fahrtbegleiter: mobil dasselbe
 * ziehbare Bottom-Sheet, auf dem Desktop die Karte in der linken Spalte.
 * Alles lokal aus `fahrplan:journey`; die Anzeige erfindet nichts, wenn noch
 * keine Fahrt abgeschlossen wurde.
 */
export function JourneyBookDialog({
  onClose,
  onPlan,
}: {
  onClose: () => void;
  /** „Jetzt planen“: Blatt schliessen und zur Verbindungssuche zurueck. */
  onPlan: () => void;
}) {
  const t = useT();
  const [snap, setSnap] = useState<SheetSnap>("full");
  const log = useJourneyLog();
  const streak = currentStreak(log.days, localNow().date);
  const earned = new Set(log.badges);
  const badgeStatus = (id: (typeof BADGE_IDS)[number], met: boolean): string => {
    if (isLevelBadge(id)) {
      const level = badgeLevel(id, log);
      if (level <= 0) return t("journey.badgeLocked");
      const nextLevel = nextBadgeLevel(id, log);
      return nextLevel == null
        ? t("journey.badgeLevelMax", { level })
        : t("journey.badgeLevelNext", { level, count: nextLevel });
    }
    return t(met ? "journey.badgeEarned" : "journey.badgeLocked");
  };

  const stats = [
    { key: "trips", label: t("journey.trips"), value: log.totalTrips },
    { key: "lines", label: t("journey.lines"), value: log.lines.length },
    { key: "streak", label: t("journey.streak"), value: streak },
  ];

  return (
    <div
      data-testid="journey-dialog"
      className="flex h-full flex-col md:absolute md:bottom-4 md:left-6 md:top-4 md:h-auto md:w-[420px] md:p-0"
    >
      <DragSheet
        snap={snap}
        onSnapSettled={setSnap}
        className="md:static md:h-auto"
        handle
        noMask
      >
        <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
          <Sheet
            role="dialog"
            ariaLabel={t("journey.title")}
            onClose={onClose}
            className="max-h-full md:w-full"
          >
            <SheetHeader {...{ [SHEET_HEAD]: "" }} className="px-4 pt-3 pb-2.5">
              <div className="min-w-0 outline-none" tabIndex={-1} data-dialog-focus>
                <h1 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--ink)]">
                  {t("journey.title")}
                </h1>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  {t("journey.subtitle")}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t("journey.close")}
                className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
              >
                <Icon name="x" size={18} />
              </button>
            </SheetHeader>

            <SheetBody className="px-4 pb-6 pt-3">
            {log.totalTrips === 0 ? (
              <EmptyTripCard onPlan={onPlan} />
            ) : (
              <>
                <dl className="grid grid-cols-3 gap-2">
                  {stats.map((stat) => (
                    <div
                      key={stat.key}
                      data-testid={`journey-stat-${stat.key}`}
                      className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--canvas)] px-2.5 py-2.5 text-center"
                    >
                      <dt className="text-[0.6875rem] font-semibold leading-tight text-[var(--ink-muted)]">
                        {stat.label}
                      </dt>
                      <dd className="mt-1 text-xl font-bold tabular text-[var(--ink)]">
                        {stat.value}
                      </dd>
                    </div>
                  ))}
                </dl>

                <section
                  aria-labelledby="journey-badges-title"
                  className="mt-5"
                >
                  <h2
                    id="journey-badges-title"
                    className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]"
                  >
                    {t("journey.badge")}
                  </h2>
                  <ul className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-3">
                    {BADGE_IDS.map((id) => {
                      const met = earned.has(id);
                      const meta = BADGE_META[id];
                      return (
                        <li
                          key={id}
                          data-badge={id}
                          data-earned={met ? "true" : "false"}
                          className={cn(
                            "flex min-w-0 items-center gap-2 rounded-[var(--radius-card)] border px-2.5 py-2",
                            met
                              ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                              : "border-dashed border-[var(--line)] bg-[var(--surface)]",
                          )}
                        >
                          <span
                            className={cn(
                              "grid size-7 shrink-0 place-items-center rounded-full",
                              met
                                ? "bg-[var(--brand)] text-[var(--on-line)]"
                                : "bg-[var(--canvas)] text-[var(--ink-muted)]",
                            )}
                          >
                            <Icon name={meta.icon} size={15} />
                          </span>
                          <span className="min-w-0">
                            <span
                              className={cn(
                                "block text-xs font-semibold leading-tight",
                                met
                                  ? "text-[var(--ink)]"
                                  : "text-[var(--ink-muted)]",
                              )}
                            >
                              {t(meta.label)}
                            </span>
                            <span
                              className={cn(
                                "mt-0.5 block text-[0.625rem] leading-tight",
                                met
                                  ? "font-semibold text-[var(--brand-strong)]"
                                  : "text-[var(--ink-muted)]",
                              )}
                            >
                              {badgeStatus(id, met)}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                {log.entries.length > 0 ? (
                  <section className="mt-5">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                      {t("journey.recent")}
                    </h2>
                    <ul className="mt-2 divide-y divide-[var(--line)] overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)]">
                      {log.entries.slice(0, 5).map((entry) => (
                        <li
                          key={entry.id}
                          className="flex items-center gap-2 px-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-sm font-medium leading-snug text-[var(--ink)]">
                              {entry.origin}{" "}
                              <span aria-hidden className="text-[var(--brand)]">
                                →
                              </span>{" "}
                              {entry.destination}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                              <span className="inline-flex items-center gap-1">
                                <Icon name="calendar" size={11} />
                                {formatDay(entry.day)}
                              </span>
                              {entry.lines.length > 0 ? (
                                <span>· {entry.lines.join(" · ")}</span>
                              ) : null}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeJourneyPlan(entry.id)}
                            aria-label={t("journey.remove")}
                            title={t("journey.remove")}
                            className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--canvas)] hover:text-[var(--delay)]"
                          >
                            <Icon name="x" size={15} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </>
            )}
            </SheetBody>
          </Sheet>
        </div>
      </DragSheet>
    </div>
  );
}
