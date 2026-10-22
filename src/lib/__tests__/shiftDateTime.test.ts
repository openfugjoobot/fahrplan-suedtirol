import { describe, expect, test } from "vitest";
import { shiftDateTime } from "../shiftDateTime";

describe("shiftDateTime", () => {
  test("verschiebt innerhalb des Tages", () => {
    expect(shiftDateTime("2026-10-22", "20:55", 30)).toEqual({ date: "2026-10-22", time: "21:25" });
  });

  test("springt über Mitternacht auf den Folgetag", () => {
    expect(shiftDateTime("2026-10-22", "23:20", 120)).toEqual({ date: "2026-10-23", time: "01:20" });
  });

  test("rückwärts über Mitternacht auf den Vortag", () => {
    expect(shiftDateTime("2026-10-22", "00:10", -30)).toEqual({ date: "2026-10-21", time: "23:40" });
  });

  test("über Monats- und Jahresgrenze", () => {
    expect(shiftDateTime("2026-12-31", "23:50", 20)).toEqual({ date: "2027-01-01", time: "00:10" });
  });
});
