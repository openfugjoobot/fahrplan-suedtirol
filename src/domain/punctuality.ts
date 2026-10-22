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
 *
 * `monitored` ist die verlässliche Aussage: nur bei `"1"` liefert EFA eine
 * echte Prognose. Fehlt das Attribut, gilt: Echtzeit und Planzeit
 * auseinander => überwacht, gleich => nicht überwacht. Ohne diese Regel galt
 * eine Linie ohne Echtzeit als „pünktlich“, weil EFA dort die Planzeit als
 * Echtzeit mitschickt.
 *
 * `delayMin` aus `controlled.delayMinutes` hat Vorrang, danach die Differenz
 * zwischen Plan- und Echtzeit (mit Mitternachts-Rollover).
 */
export function derivePunctuality(
  planned?: string | null,
  realtime?: string | null,
  delayMin?: number | null,
  monitored?: string | null,
): Punctuality {
  if (!planned || !realtime) return { kind: "unknown" };

  const flag = String(monitored ?? "").trim();
  const differs = planned !== realtime;
  // Explizites "0": keine Echtzeit, egal was die Zeiten sagen.
  if (flag === "0") return { kind: "unknown" };
  // Kein Attribut: nur dann überwacht, wenn sich die Zeiten unterscheiden.
  if (flag !== "1" && !differs) return { kind: "unknown" };

  if (typeof delayMin === "number" && Number.isFinite(delayMin)) {
    return { kind: "known", delayMin };
  }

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
