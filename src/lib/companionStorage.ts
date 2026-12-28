import {
  clockMinutes,
  companionLegOver,
  type CompanionPlan,
  type CompanionState,
} from "@/domain/companion";
import { STORAGE_KEYS, getStoredItem, removeStoredItem, setStoredItem } from "./storageKeys";
import { localNow } from "./zone";

export interface StoredCompanion {
  plan: CompanionPlan;
  state: CompanionState;
}

const PHASES = new Set([
  "before-boarding",
  "riding",
  "waiting-transfer",
  "done",
  "cancelled",
]);

function normalise(value: unknown): StoredCompanion | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<StoredCompanion>;
  const plan = raw.plan;
  const state = raw.state;
  if (!plan || typeof plan.id !== "string" || !Array.isArray(plan.legs) || plan.legs.length === 0) {
    return null;
  }
  if (!state || state.planId !== plan.id || !PHASES.has(String(state.phase))) return null;
  if (!plan.origin || !plan.destination || !Array.isArray(plan.noticeKeys)) return null;
  return { plan, state };
}

/** Aktive Fahrt aus localStorage lesen. Kaputte Werte werden verworfen. */
export function readCompanion(): StoredCompanion | null {
  const text = getStoredItem(STORAGE_KEYS.companion);
  if (!text) return null;
  try {
    const value = normalise(JSON.parse(text));
    if (!value) return null;
    /*
      Ein Plan von einem früheren Tag wird verworfen statt wieder angemeldet.
      Sonst schickt der Mount-Effekt ihn beim nächsten App-Start erneut an den
      Server, und der wertet ihn wegen der reinen Uhrzeit als „heute" aus.
    */
    const leg = value.plan.legs[value.state.legIndex];
    const now = localNow();
    const clockMin = clockMinutes(now.time);
    if (leg && clockMin != null && companionLegOver(leg, now.date, clockMin)) return null;
    return value;
  } catch {
    return null;
  }
}

export function writeCompanion(value: StoredCompanion): void {
  try {
    setStoredItem(STORAGE_KEYS.companion, JSON.stringify(value));
  } catch {
    /* privater Modus oder voller Speicher */
  }
}

export function clearCompanion(): void {
  removeStoredItem(STORAGE_KEYS.companion);
}
