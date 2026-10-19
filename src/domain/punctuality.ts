/**
 * Realtime state of a stop or departure.
 *
 * The union makes it impossible to render "on time" for data that never
 * carried a real time — the prototype's core honesty bug.
 */
export type Punctuality =
  | { kind: "known"; delayMin: number }
  | { kind: "unknown" };

function toMinutes(clock: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

/**
 * Derives punctuality from the fields EFA actually provides.
 * `delayMin` from `controlled.delayMinutes` wins when present; otherwise the
 * difference between planned and real clock is used, with midnight rollover.
 */
export function derivePunctuality(
  planned?: string | null,
  realtime?: string | null,
  delayMin?: number | null,
): Punctuality {
  if (typeof delayMin === "number" && Number.isFinite(delayMin)) {
    return { kind: "known", delayMin };
  }
  if (!planned || !realtime) return { kind: "unknown" };

  const plannedMin = toMinutes(planned);
  const realtimeMin = toMinutes(realtime);
  if (plannedMin == null || realtimeMin == null) return { kind: "unknown" };

  let delta = realtimeMin - plannedMin;
  if (delta < -720) delta += 1440; // realtime after midnight
  if (delta > 720) delta -= 1440; // planned after midnight
  return { kind: "known", delayMin: delta };
}

export function isOnTime(p: Punctuality): boolean {
  return p.kind === "known" && p.delayMin <= 0;
}

/** German label shared by every view, so wording never drifts. */
export function punctualityLabel(p: Punctuality): string {
  if (p.kind === "unknown") return "keine Echtzeit";
  if (p.delayMin <= 0) return "pünktlich";
  return `+${p.delayMin} min`;
}
