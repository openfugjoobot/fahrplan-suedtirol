import { describe, it, expect } from "vitest";
import { derivePunctuality, isOnTime, punctualityLabel } from "../punctuality";

describe("derivePunctuality", () => {
  it("uses the delay field when present", () => {
    expect(derivePunctuality("12:01", "12:03", 2)).toEqual({ kind: "known", delayMin: 2 });
  });
  it("reports unknown when no realtime exists", () => {
    expect(derivePunctuality("12:01", null, null)).toEqual({ kind: "unknown" });
  });
  it("treats a matched realtime as on time", () => {
    expect(derivePunctuality("12:01", "12:01", null)).toEqual({ kind: "known", delayMin: 0 });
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
