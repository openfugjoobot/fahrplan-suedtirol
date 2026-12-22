import { afterEach, describe, expect, it, vi } from "vitest";
import { REDUCED_MOTION_QUERY, prefersReducedMotion } from "../motion";

/**
 * Eine Abfrage für alle: dieselbe stand vorher sechsmal im Code, jedes Mal mit
 * eigener Vorsicht gegenüber `matchMedia`. Wichtig ist die Antwort auf die
 * Frage „was gilt, wenn es `matchMedia` nicht gibt" — dann läuft die Bewegung.
 */
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("prefersReducedMotion", () => {
  it("folgt der Systemeinstellung", () => {
    const matchMedia = vi.fn((query: string) => ({ matches: query === REDUCED_MOTION_QUERY }));
    vi.stubGlobal("window", { matchMedia });

    expect(prefersReducedMotion()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
  });

  it("sagt nein, wenn die Bewegung erlaubt ist", () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    expect(prefersReducedMotion()).toBe(false);
  });

  it("sagt nein ohne Browser (Server-Rendern, jsdom)", () => {
    vi.stubGlobal("window", undefined);
    expect(prefersReducedMotion()).toBe(false);
  });

  it("sagt nein, wenn der Browser kein matchMedia kennt", () => {
    // Sehr alte Browser und jsdom ohne `pretendToBeVisual`.
    vi.stubGlobal("window", {});
    expect(prefersReducedMotion()).toBe(false);
  });
});
