import { describe, expect, test } from "vitest";
import { render } from "@testing-library/react";
import { HeroIllustration } from "../HeroIllustration";

describe("HeroIllustration", () => {
  test("zeigt die Route sofort, wenn es keinen Beobachter gibt (jsdom)", () => {
    const { container } = render(<HeroIllustration />);
    // Ohne IntersectionObserver darf die Zeichnung nicht unsichtbar bleiben.
    expect(container.querySelector(".fp-landing__illo--play")).not.toBeNull();
  });

  test("laesst ein Fahrzeug die Route entlangfahren", () => {
    const { container } = render(<HeroIllustration />);
    const fahrzeug = container.querySelector(".fp-illo__runner");
    expect(fahrzeug, "Fahrzeugpunkt fehlt").not.toBeNull();
    /*
      Der Punkt faehrt per CSS `offset-path` dieselbe Linie wie die gezeichnete
      Route. Der Pfad steht als Attribut, damit eine Aenderung der Route nicht
      nur die Linie, sondern auch die Fahrt mitzieht.
    */
    expect(fahrzeug?.getAttribute("data-path")).toContain("M56 230");
  });
});
