import { describe, expect, it } from "vitest";
import { distanceMeters } from "../geo";

describe("distanceMeters", () => {
  it("ist 0 für denselben Punkt", () => {
    const p = { lat: 46.4983, lon: 11.3548 };
    expect(distanceMeters(p, p)).toBe(0);
  });

  it("rechnet den Breitengrad-Abstand (1° ≈ 111 km)", () => {
    const d = distanceMeters({ lat: 46.0, lon: 11.0 }, { lat: 47.0, lon: 11.0 });
    expect(d).toBeGreaterThan(110_000);
    expect(d).toBeLessThan(112_000);
  });

  it("trifft eine bekannte kurze Strecke (Bozen Waltherplatz → Bahnhof)", () => {
    // EFA nennt für diese beiden Haltestellen 249 m Abstand zum Suchpunkt;
    // die Luftlinie zwischen ihnen liegt in derselben Größenordnung.
    const d = distanceMeters(
      { lat: 46.497856, lon: 11.354295 },
      { lat: 46.496696, lon: 11.357737 },
    );
    expect(d).toBeGreaterThan(150);
    expect(d).toBeLessThan(400);
  });

  it("ist symmetrisch", () => {
    const a = { lat: 46.4, lon: 11.3 };
    const b = { lat: 46.5, lon: 11.4 };
    expect(distanceMeters(a, b)).toBe(distanceMeters(b, a));
  });
});
