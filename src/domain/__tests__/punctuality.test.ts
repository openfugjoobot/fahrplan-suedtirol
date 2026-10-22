import { describe, it, expect } from "vitest";
import { derivePunctuality, isOnTime, punctualityLabel } from "../punctuality";

describe("derivePunctuality", () => {
  it("uses the delay field when present", () => {
    expect(derivePunctuality("12:01", "12:03", 2)).toEqual({ kind: "known", delayMin: 2 });
  });
  it("reports unknown when no realtime exists", () => {
    expect(derivePunctuality("12:01", null, null)).toEqual({ kind: "unknown" });
  });
  it("treats a matched realtime as on time only when EFA marks it monitored", () => {
    // Gleiche Zeit + monitored="1" -> echte Prognose, pünktlich.
    expect(derivePunctuality("12:01", "12:01", null, "1")).toEqual({ kind: "known", delayMin: 0 });
    // Gleiche Zeit ohne monitored -> keine Prognose (EFA spiegelt die Planzeit).
    expect(derivePunctuality("12:01", "12:01", null)).toEqual({ kind: "unknown" });
    expect(derivePunctuality("12:01", "12:01", null, "0")).toEqual({ kind: "unknown" });
  });
  it("treats an early departure as a known negative delta", () => {
    expect(derivePunctuality("10:30", "10:28", null, "1")).toEqual({ kind: "known", delayMin: -2 });
  });
  it("handles midnight rollover", () => {
    expect(derivePunctuality("23:58", "00:03", null)).toEqual({ kind: "known", delayMin: 5 });
  });
  it("ignores a non-numeric delay field", () => {
    expect(derivePunctuality("12:01", "12:04", Number.NaN)).toEqual({ kind: "known", delayMin: 3 });
  });
  it("returns unknown for malformed clocks", () => {
    expect(derivePunctuality("nope", "12:00", null)).toEqual({ kind: "unknown" });
  });
});

describe("labels", () => {
  it("never says pünktlich without realtime", () => {
    expect(punctualityLabel({ kind: "unknown" })).toBe("keine Echtzeit");
    expect(isOnTime({ kind: "unknown" })).toBe(false);
  });
  it("labels a known delay", () => {
    expect(punctualityLabel({ kind: "known", delayMin: 3 })).toBe("+3 min");
  });
});
