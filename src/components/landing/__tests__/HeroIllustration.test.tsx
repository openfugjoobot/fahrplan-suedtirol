import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { render } from "@testing-library/react";
import { HeroIllustration } from "../HeroIllustration";

describe("HeroIllustration", () => {
  test("zeichnet die Route und den laufenden Punkt ohne JavaScript-Zustand", () => {
    const { container } = render(<HeroIllustration />);
    expect(container.querySelector(".fp-landing__illo")).not.toBeNull();
    const fahrzeug = container.querySelector(".fp-illo__runner");
    expect(fahrzeug, "Fahrzeugpunkt fehlt").not.toBeNull();
    expect(fahrzeug?.getAttribute("data-path")).toContain("M56 230");
  });

  /*
    Der Punkt ist der Standortpunkt aus der App: gefüllter Kern und ein Ring,
    der nach aussen läuft. Der Ring ist hier aber gedeckelt (1,55-fach statt
    2,6-fach wie in `.user-dot__pulse`), weil er sonst größer würde als ein
    Halt und die Zeichnung übertönen.
  */
  test("pulsiert als Standortpunkt, aber gedeckelt", () => {
    const { container } = render(<HeroIllustration />);
    const puls = container.querySelector(".fp-illo__pulse");
    expect(puls, "Pulsring fehlt").not.toBeNull();
    expect(puls?.getAttribute("r")).not.toBe("0");

    const css = readFileSync("src/components/landing/landing.css", "utf8");
    const block = css.slice(css.indexOf(".fp-illo__pulse {"));
    expect(block.slice(0, 300)).toMatch(/animation:\s*fpIlloPing/);
    // Ohne eigenen Mittelpunkt skaliert der Ring um den Ursprung des Bildes.
    expect(block.slice(0, 300)).toMatch(/transform-box:\s*fill-box/);

    const keyframes = css.slice(css.indexOf("@keyframes fpIlloPing"));
    const ende = keyframes.slice(0, 200).match(/scale\(([\d.]+)\)/g) ?? [];
    expect(ende.length, "Puls ohne Skalierung").toBeGreaterThan(0);
    const groesster = Math.max(...ende.map((s) => Number(s.match(/[\d.]+/)?.[0] ?? "0")));
    expect(groesster).toBeLessThanOrEqual(2);
  });
});
