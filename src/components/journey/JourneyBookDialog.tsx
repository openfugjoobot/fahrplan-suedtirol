"use client";

import { useState } from "react";
import { useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { DragSheet } from "@/components/ui/DragSheet";
import { Sheet, SheetBody, SheetHeader } from "@/components/ui/Sheet";
import { EmptyTripCard } from "@/components/ui/EmptyTripCard";
import { RouteChip } from "@/components/ui/RouteChip";
import { useJourneyLog } from "@/hooks/useJourneyLog";
import {
  badgeLevel,
  badgeProgress,
  currentStreak,
  nextOverallLevel,
  overallLevel,
  overallPoints,
} from "@/domain/journeyLog";
import { removeJourneyPlan } from "@/lib/journeyStorage";
import { localNow } from "@/lib/zone";
import { SHEET_HEAD } from "@/lib/sheetMarkers";
import type { SheetSnap } from "@/lib/sheetGeometry";
import { cn } from "@/lib/cn";
import { BADGE_GROUPS, BADGE_META } from "./badgeMeta";

/** "2026-12-19" → "19.12.2026" (Sprache egal: reines Zahlenformat). */
function formatDay(day: string): string {
  const [year, month, date] = day.split("-");
  if (!year || !month || !date) return day;
  return `${date}.${month}.${year}`;
}

/**
 * Fortschrittsbalken ohne eigene Aussage: Wert und Ziel stehen als Text
 * daneben, der Balken ist reine Veranschaulichung (`aria-hidden`).
 */
function LevelBar({ ratio }: { ratio: number }) {
  const width = Math.min(100, Math.max(0, Math.round(ratio * 100)));
  return (
    <span
      aria-hidden="true"
      data-level-bar=""
      className="mt-1 block h-1.5 w-full overflow-hidden rounded-[var(--radius-pill)] bg-[var(--canvas)]"
    >
      <span
        className="block h-full rounded-[var(--radius-pill)] bg-[var(--brand)] transition-[width] duration-[var(--motion-base)] ease-[var(--ease-out)]"
        style={{ width: `${width}%` }}
      />
    </span>
  );
}

/**
 * Fahrtenbuch als Sheet wie Meldungen und Fahrtbegleiter: mobil dasselbe
 * ziehbare Bottom-Sheet, auf dem Desktop die Karte in der linken Spalte.
 * Alles lokal aus `fahrplan:journey`; die Anzeige erfindet nichts, wenn noch
 * keine Fahrt abgeschlossen wurde.
 *
 * Abzeichen stehen nach Thema gruppiert und als gleich grosse Kacheln: eine
 * Zeile sagt, wie man sie bekommt, der Status darunter nur Level und Ziel.
 * Die Fahrten darunter sind dieselben Chips wie „Zuletzt gesucht" in der
 * Suchmaske (Wunsch 23.12.).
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
  // Gesamtlevel = Summe der Stufen aller Abzeichen, nicht nur der Fahrten.
  const points = overallPoints(log);
  const level = overallLevel(log);
  const nextLevel = nextOverallLevel(log);

  /*
    Jedes Abzeichen ist ein Zaehler-Abzeichen: der Status nennt immer Level
    und den Stand (z. B. „Level 2 · 6/10“). Stufe 0 hat noch keinen Level zum
    Anzeigen — dort steht nur das naechste Ziel.
  */

  const stats = [
    { key: "trips", icon: "star-filled" as const, label: t("journey.trips"), value: log.totalTrips },
    { key: "lines", icon: "route" as const, label: t("journey.lines"), value: log.lines.length },
    { key: "streak", icon: "calendar" as const, label: t("journey.streak"), value: streak },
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
              <IconButton
                icon="x"
                size="lg"
                iconSize={18}
                label={t("journey.close")}
                onClick={onClose}
              />
            </SheetHeader>

            <SheetBody className="px-4 pb-6 pt-3">
            {log.totalTrips === 0 ? (
              <EmptyTripCard onPlan={onPlan} />
            ) : (
              <>
                {/* -------------------------------------------------- Bilanz */}
                <section className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)]">
                  <dl className="grid grid-cols-3 divide-x divide-[var(--line)]">
                    {stats.map((stat) => (
                      <div
                        key={stat.key}
                        data-testid={`journey-stat-${stat.key}`}
                        className="flex min-w-0 flex-col items-center gap-0.5 px-2 py-3 text-center"
                      >
                        <Icon
                          name={stat.icon}
                          size={14}
                          className="text-[var(--brand)]"
                        />
                        <dt className="mt-0.5 text-[0.6875rem] font-semibold leading-tight text-[var(--ink-muted)]">
                          {stat.label}
                        </dt>
                        <dd className="text-xl font-bold leading-tight tabular text-[var(--ink)]">
                          {stat.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <div className="border-t border-[var(--line)] px-3 py-2.5">
                    <p className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="min-w-0 text-[var(--ink-muted)]">
                        {t("journey.overallNext", {
                          level,
                          count: nextLevel - points,
                          next: level + 1,
                        })}
                      </span>
                      <span className="shrink-0 font-semibold tabular text-[var(--brand-strong)]">
                        {`${points}/${nextLevel}`}
                      </span>
                    </p>
                    <LevelBar ratio={points / nextLevel} />
                  </div>
                </section>

                {/* ----------------------------------------------- Abzeichen */}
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
                  <div className="mt-2 space-y-3.5">
                    {BADGE_GROUPS.map((group) => (
                      <div key={group.id}>
                        <h3 className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--brand-strong)]">
                          {t(group.label)}
                        </h3>
                        <ul className="mt-1.5 grid auto-rows-fr grid-cols-2 gap-2">
                          {group.badgeIds.map((id) => {
                            /*
                              Stufe immer aus der Bilanz ableiten, nicht aus
                              dem gespeicherten `badges`: nach Migration oder
                              einem entfernten Eintrag kann die Liste hinterher-
                              hinken, die Stufe ist die Wahrheit.
                            */
                            const stufe = badgeLevel(id, log);
                            const met = stufe >= 1;
                            const meta = BADGE_META[id];
                            const progress = badgeProgress(id, log);
                            const status =
                              stufe <= 0
                                ? t("journey.badgeLevelGoal", {
                                    count: progress.target,
                                  })
                                : t("journey.badgeLevelNext", {
                                    level: stufe,
                                    current: progress.current,
                                    target: progress.target,
                                  });
                            return (
                              <li
                                key={id}
                                data-badge={id}
                                data-earned={met ? "true" : "false"}
                                className={cn(
                                  /*
                                    Gleiche Kachelhoehe in allen Gruppen: das
                                    Raster setzt die Zeilenhoehe, die Mindest-
                                    hoehe haelt auch die letzte Zeile bei der
                                    Stufen-Gruppe mit. Unter 360 px braucht der
                                    Text zwei Zeilen mehr — dort waechst die
                                    Mindesthoehe mit, sonst waeren die Gruppen
                                    unterschiedlich hoch.
                                  */
                                  "flex h-full min-h-[8.25rem] min-w-0 flex-col gap-1 rounded-[var(--radius-card)] border p-2.5 max-[359px]:min-h-[9.25rem]",
                                  met
                                    ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                                    : "border-dashed border-[var(--line)] bg-[var(--surface)]",
                                )}
                              >
                                <div className="flex min-w-0 items-center gap-2">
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
                                  <span
                                    className={cn(
                                      "min-w-0 text-xs font-semibold leading-tight",
                                      met
                                        ? "text-[var(--ink)]"
                                        : "text-[var(--ink-muted)]",
                                    )}
                                  >
                                    {t(meta.label)}
                                  </span>
                                </div>
                                <p className="text-[0.6875rem] leading-snug text-[var(--ink-muted)]">
                                  {t(meta.desc)}
                                </p>
                                <p
                                  className={cn(
                                    "mt-auto text-[0.625rem] font-semibold leading-tight",
                                    met
                                      ? "text-[var(--brand-strong)]"
                                      : "text-[var(--ink-muted)]",
                                  )}
                                >
                                  {status}
                                </p>
                                <LevelBar ratio={progress.current / progress.target} />
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                </section>

                {/* -------------------------------------------------- Fahrten */}
                {log.entries.length > 0 ? (
                  <section
                    aria-labelledby="journey-trips-title"
                    className="mt-5"
                  >
                    <h2
                      id="journey-trips-title"
                      className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]"
                    >
                      {t("journey.allTrips")}
                    </h2>
                    {/*
                      Alle gespeicherten Fahrten (max. 30) in einem intern
                      scrollenden Bereich — sonst schoebe die Liste die
                      Abzeichen aus dem Bild. `tabIndex` macht den Scroller
                      per Tastatur erreichbar (axe: scrollable-region-focusable);
                      `SheetBody` deckt den inneren Kasten nicht ab.
                    */}
                    <ul
                      tabIndex={0}
                      aria-label={t("journey.allTrips")}
                      className="mt-2 max-h-[15rem] space-y-1.5 overflow-y-auto overscroll-contain pr-1"
                    >
                      {log.entries.map((entry) => (
                        <li key={entry.id} className="min-w-0">
                          <RouteChip
                            className="w-full"
                            from={entry.origin}
                            to={entry.destination}
                            meta={
                              entry.lines.length > 0
                                ? `${formatDay(entry.day)} · ${entry.lines.join(" · ")}`
                                : formatDay(entry.day)
                            }
                            removeLabel={`${t("journey.remove")}: ${entry.origin} → ${entry.destination}`}
                            onRemove={() => removeJourneyPlan(entry.id)}
                          />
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
