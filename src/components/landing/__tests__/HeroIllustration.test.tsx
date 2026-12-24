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
    Der Punkt ist der Standortpunkt aus der App: gefüllter Kern, heller Ring
    und ein Ring, der nach aussen läuft. Damit die beiden nicht auseinander
    laufen, wenn jemand `.user-dot` umbaut, hängt der Puls an denselben
    Keyframes (`fp-user-ping`) statt an einer eigenen Kopie.
  */
  test("pulsiert mit denselben Keyframes wie der Standortpunkt in der App", () => {
    const { container } = render(<HeroIllustration />);
    const puls = container.querySelector(".fp-illo__pulse");
    expect(puls, "Pulsring fehlt").not.toBeNull();
    expect(puls?.getAttribute("r")).not.toBe("0");

    const css = readFileSync("src/components/landing/landing.css", "utf8");
    const block = css.slice(css.indexOf(".fp-illo__pulse {"));
    expect(block.slice(0, 260)).toMatch(/animation:\s*fp-user-ping/);
    // Ohne eigenen Mittelpunkt skaliert der Ring um den Ursprung des Bildes.
    expect(block.slice(0, 260)).toMatch(/transform-box:\s*fill-box/);

    const global = readFileSync("src/app/globals.css", "utf8");
    expect(global).toMatch(/@keyframes fp-user-ping/);
  });
});
