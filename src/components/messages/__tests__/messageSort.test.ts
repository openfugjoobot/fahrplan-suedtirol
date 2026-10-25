import { describe, expect, it } from "vitest";
import { windowDistance } from "../MessageList";

/**
 * Zweites Sortierkriterium der Meldungsliste:
 * |Anfang − heute| + |Ende − heute| (Tage). Kleiner = weiter oben.
 */
describe("windowDistance", () => {
  const heute = "2026-10-25";

  it("zählt beide Ränder als Abstand zu heute", () => {
    // 13.07.2026 → 104 Tage zurück, 31.07.2027 → 279 Tage voraus.
    expect(windowDistance({ validFrom: "2026-07-13", validTo: "2027-07-31" }, heute)).toBe(104 + 279);
  });

  it("ist 2 für ein Fenster rund um heute (Ivan-Beispiel)", () => {
    // 27.02.–29.02. bei heute = 27.02. → 0 + 2.
    expect(windowDistance({ validFrom: "2026-02-27", validTo: "2026-02-29" }, "2026-02-27")).toBe(2);
  });

  it("ist 0, wenn beide Ränder heute sind", () => {
    expect(windowDistance({ validFrom: heute, validTo: heute }, heute)).toBe(0);
  });

  it("behandelt einen fehlenden Rand als heute (Delta 0)", () => {
    expect(windowDistance({ validFrom: "2026-10-24" }, heute)).toBe(1);
    expect(windowDistance({ validTo: "2026-10-26" }, heute)).toBe(1);
    expect(windowDistance({}, heute)).toBe(0);
  });

  it("rechnet in Tagen, vorwärts wie rückwärts gleich", () => {
    expect(windowDistance({ validFrom: "2026-10-15" }, heute)).toBe(10);
    expect(windowDistance({ validFrom: "2026-11-04" }, heute)).toBe(10);
  });

  it("sortiert ein nahes Fenster vor ein fernes", () => {
    const nah = windowDistance({ validFrom: "2026-10-01", validTo: "2026-11-30" }, heute);
    const fern = windowDistance({ validFrom: "2024-01-01", validTo: "2029-12-31" }, heute);
    expect(nah).toBeLessThan(fern);
  });
});
