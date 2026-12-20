"use client";

import { useT, type TFunction } from "@/i18n/provider";
import { durationParts, formatDuration } from "@/lib/duration";

/**
 * Dauer sichtbar kompakt, gesprochen ausgeschrieben.
 *
 * Sichtbar steht "1:41 h". Screenreader lesen den Doppelpunkt aber als
 * Uhrzeit ("ein Uhr einundvierzig"). Deshalb ist der sichtbare Text
 * `aria-hidden` und daneben steht `sr-only` "1 Stunde 41 Minuten".
 *
 * `spokenDuration` gibt denselben Text fuer Saetze mit Platzhalter
 * ("in {duration}") zurueck.
 */
export function spokenDuration(t: TFunction, input: string | number): string {
  const parts = durationParts(input);
  if (!parts) return String(input);
  const minutes = t(parts.minutes === 1 ? "duration.minutesOne" : "duration.minutesMany", {
    minutes: parts.minutes,
  });
  if (parts.hours === 0) return minutes;
  const hours = t(parts.hours === 1 ? "duration.hoursOne" : "duration.hoursMany", {
    hours: parts.hours,
  });
  if (parts.minutes === 0) return hours;
  return t("duration.hoursMinutes", { hours, minutes });
}

export function DurationText({
  value,
  className,
}: {
  /** EFA-Uhr ("03:36") oder Minutenzahl. */
  value: string | number;
  className?: string;
}) {
  const t = useT();
  return (
    <span className={className}>
      <span aria-hidden="true">{formatDuration(value)}</span>
      <span className="sr-only">{spokenDuration(t, value)}</span>
    </span>
  );
}
