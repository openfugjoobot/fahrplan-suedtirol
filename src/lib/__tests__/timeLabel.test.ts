import { describe, expect, test } from "vitest";
import { minutesUntil } from "@/lib/timeLabel";

describe("minutesUntil", () => {
  test("zählt bis zur angegebenen Uhrzeit", () => {
    expect(minutesUntil("20:47", "20:36")).toBe(11);
    expect(minutesUntil("20:36", "20:36")).toBe(0);
    expect(minutesUntil("20:30", "20:36")).toBe(-6);
  });

  test("nach Mitternacht liegt die Abfahrt in der Zukunft", () => {
    // 00:05 ist von 23:50 aus 15 Minuten weg, nicht -1425.
    expect(minutesUntil("00:05", "23:50")).toBe(15);
  });

  test("unlesbare Zeit ergibt null", () => {
    expect(minutesUntil(null, "20:36")).toBeNull();
    expect(minutesUntil("", "20:36")).toBeNull();
    expect(minutesUntil("jetzt", "20:36")).toBeNull();
    expect(minutesUntil("20:47", "kaputt")).toBeNull();
  });

  test("Verspätung: der Countdown zählt die erwartete, nicht die Planzeit", () => {
    /*
      Der Fehler vom 07.12.: „3 min" neben „20:36 +50". Gegen die Planzeit
      waren es 11 Minuten, gegen die erwartete (21:26) sind es 51 — deshalb
      steht dort jetzt keine Minute mehr, sondern die Uhrzeit.
    */
    const jetzt = "20:25";
    expect(minutesUntil("20:36", jetzt)).toBe(11);
    expect(minutesUntil("21:26", jetzt)).toBe(61);
  });
});
