import { describe, expect, test } from "vitest";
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
});
