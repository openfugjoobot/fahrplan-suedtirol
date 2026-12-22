import { afterEach, describe, expect, test, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { CompanionShowcase } from "../CompanionShowcase";
import { withI18n } from "@/i18n/testing";

afterEach(() => {
  delete document.documentElement.dataset.theme;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const seite = () => render(withI18n(<CompanionShowcase locale="de" />, "de"));

describe("CompanionShowcase", () => {
  test("erzaehlt die Fahrt in vier Etappen und nennt den Datenschutz", () => {
    const { container } = seite();
    for (const titel of ["Losgehen", "Einsteigen", "Umsteigen", "Ankommen"]) {
      expect(screen.getByText(titel)).toBeInTheDocument();
    }
    expect(screen.getByText("Dein Standort bleibt auf deinem Gerät.")).toBeInTheDocument();
    /* Vier Zeilen der Kette — dieselbe Achse und dieselben Knoten wie in der App. */
    expect(container.querySelectorAll(".fp-comp__stage")).toHaveLength(4);
    expect(container.querySelector('[data-testid="companion-node-start"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="companion-node-destination"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="companion-node-interchange"]')).not.toBeNull();
  });

  test("zeigt bei reduzierter Bewegung alles fertig, ohne Scroll-Listener", () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      media: "",
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
    const zuhoerer = vi.spyOn(window, "addEventListener");
    const { container } = seite();
    /* Fertig: die mittlere Etappe ist gefahren (kleiner gefuellter Knoten). */
    expect(container.querySelector('[data-testid="companion-node-passed"]')).not.toBeNull();
    expect(screen.getByText("Einsteigen: Linie 10A")).toBeInTheDocument();
    expect(zuhoerer.mock.calls.some(([typ]) => typ === "scroll")).toBe(false);
  });

  test("haengt den Scroll-Zuhoerer ein und beim Unmount wieder aus", () => {
    const dazu = vi.spyOn(window, "addEventListener");
    const weg = vi.spyOn(window, "removeEventListener");
    const { unmount } = seite();
    expect(dazu.mock.calls.some(([typ]) => typ === "scroll")).toBe(true);
    unmount();
    expect(weg.mock.calls.some(([typ]) => typ === "scroll")).toBe(true);
  });

  test("folgt dem Farbschema beim Umschalten der Darstellung", async () => {
    render(withI18n(<CompanionShowcase locale="de" />, "de"));
    const bild = screen.getByRole("img", { name: /Fahrtbegleiter/ }) as HTMLImageElement;
    expect(bild.getAttribute("src")).toContain("fahrbegleiter-light-de.webp");
    act(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await waitFor(() =>
      expect(bild.getAttribute("src")).toContain("fahrbegleiter-dark-de.webp"),
    );
  });
});
