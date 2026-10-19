import { describe, expect, test } from "vitest";
import { shiftTime } from "../shiftTime";

describe("shiftTime", () => {
  test("rechnet Minuten vorwärts", () => {
    expect(shiftTime("21:18", 30)).toEqual({ time: "21:48", days: 0 });
  });

  test("behandelt den Tageswechsel", () => {
    expect(shiftTime("23:48", 30)).toEqual({ time: "00:18", days: 1 });
  });

  test("rechnet rückwärts mit Tageswechsel", () => {
    expect(shiftTime("00:18", -30)).toEqual({ time: "23:48", days: -1 });
  });

  test("negative Minuten bleiben innerhalb eines Tages", () => {
    expect(shiftTime("10:10", -25)).toEqual({ time: "09:45", days: 0 });
  });
});
