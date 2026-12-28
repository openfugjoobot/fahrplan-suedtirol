import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialCompanionState, type CompanionPlan } from "@/domain/companion";
import { readCompanion, writeCompanion } from "../companionStorage";

const PLAN: CompanionPlan = {
  id: "plan-alt",
  createdAt: 0,
  origin: { id: "a", name: "Start" },
  destination: { id: "b", name: "Ziel" },
  legs: [
    {
      index: 0,
      line: "201",
      direction: "Ziel",
      product: "Bus",
      date: "2026-12-22",
      from: { id: "a", name: "Start", planned: "11:39" },
      to: { id: "b", name: "Ziel", planned: "12:00" },
    },
  ],
  leadMinutes: 5,
  alightStopsBefore: 2,
  noticeKeys: [],
};

function store(plan: CompanionPlan, now: number): void {
  writeCompanion({
    plan,
    state: { ...initialCompanionState(plan, now), phase: "before-boarding" },
  });
}

describe("readCompanion: Plandatum", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it("liest den Plan an seinem eigenen Tag", () => {
    vi.setSystemTime(Date.parse("2026-12-22T08:00:00Z")); // 09:00 Ortszeit
    store(PLAN, Date.parse("2026-12-22T08:00:00Z"));
    expect(readCompanion()).not.toBeNull();
  });

  it("verwirft einen Plan von einem frueheren Tag", () => {
    // Der gemeldete Fall: Plan vom 22.12. wird am 28.12. wieder angemeldet.
    vi.setSystemTime(Date.parse("2026-12-28T05:37:00Z")); // 06:37 Ortszeit
    store(PLAN, Date.parse("2026-12-22T08:00:00Z"));
    expect(readCompanion()).toBeNull();
  });
});
