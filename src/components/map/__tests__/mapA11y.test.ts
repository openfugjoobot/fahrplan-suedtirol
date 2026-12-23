import { describe, expect, it } from "vitest";
import type * as ml from "maplibre-gl";
import { hideMapFurniture } from "../mapA11y";

function fakeMap() {
  const canvas = document.createElement("canvas");
  const container = document.createElement("div");
  container.innerHTML = `
    <div class="maplibregl-ctrl-scale">100 m</div>
    <details class="maplibregl-ctrl-attrib">
      <summary class="maplibregl-ctrl-attrib-button">i</summary>
      <a href="https://openstreetmap.org">OpenStreetMap</a>
    </details>
    <div class="maplibregl-ctrl-group"><button type="button">+</button></div>
    <div class="maplibregl-popup"><button type="button">Popup</button></div>
  `;
  return {
    map: {
      getCanvas: () => canvas,
      getContainer: () => container,
      // Der Beobachter haengt an der Karte und verschwindet mit ihr.
      once: () => undefined,
    } as unknown as ml.Map,
    canvas,
    container,
  };
}

describe("hideMapFurniture", () => {
  it("nimmt Maßstab und Attribution aus dem Accessibility-Baum", () => {
    const { map, canvas, container } = fakeMap();
    hideMapFurniture(map);

    expect(canvas).toHaveAttribute("aria-hidden", "true");
    expect(canvas.tabIndex).toBe(-1);

    for (const el of container.querySelectorAll(".maplibregl-ctrl-scale, .maplibregl-ctrl-attrib")) {
      expect(el).toHaveAttribute("aria-hidden", "true");
    }
    // Fokussierbares Zubehör fliegt aus der Tab-Reihenfolge (aria-hidden-focus).
    expect(container.querySelector("summary")).toHaveAttribute("tabindex", "-1");
    expect(container.querySelector(".maplibregl-ctrl-attrib a")).toHaveAttribute("tabindex", "-1");
  });

  it("lässt die Kartenknöpfe bedienbar und beschriftet", () => {
    /*
      Seit die Bedienung nativ ist (23.12.), sind Zoom, Kompass und Standort
      echte Buttons mit `title`/`aria-label`. Sie dürfen nicht im
      `aria-hidden`-Baum landen — sonst wären sie per Tastatur unerreichbar.
    */
    const { map, container } = fakeMap();
    hideMapFurniture(map);

    const gruppe = container.querySelector(".maplibregl-ctrl-group")!;
    expect(gruppe).not.toHaveAttribute("aria-hidden");
    expect(gruppe.querySelector("button")).not.toHaveAttribute("tabindex");
  });

  it("lässt Popups und ihre Knöpfe lesbar", () => {
    const { map, container } = fakeMap();
    hideMapFurniture(map);

    const popup = container.querySelector(".maplibregl-popup")!;
    expect(popup).not.toHaveAttribute("aria-hidden");
    expect(popup.querySelector("button")).not.toHaveAttribute("tabindex");
  });

  it("härtet die Attribution nach, die MapLibre erst beim Laden einsetzt", async () => {
    /*
      Befund 22.12.: MapLibre baut die kompakte Attribution erst mit dem Stil
      auf. Der einmalige Durchlauf zur Bauzeit sah nur das leere Gerüst, danach
      stand der OpenStreetMap-Link wieder in der Tab-Reihenfolge — mitten in
      einem `aria-hidden`-Baum (axe `aria-hidden-focus` auf der Landing Page).
    */
    const { map, container } = fakeMap();
    container.innerHTML = "";
    hideMapFurniture(map);

    // Wie MapLibre: der Kasten entsteht später, mit Link und Zusammenfassung.
    container.innerHTML = `
      <details class="maplibregl-ctrl-attrib maplibregl-compact" open>
        <summary>i</summary>
        <div class="maplibregl-ctrl-attrib-inner">
          Protomaps © <a href="https://openstreetmap.org">OpenStreetMap</a>
        </div>
      </details>
    `;
    // MutationObserver läuft als Mikrotask.
    await Promise.resolve();

    const attrib = container.querySelector(".maplibregl-ctrl-attrib")!;
    expect(attrib).toHaveAttribute("aria-hidden", "true");
    expect(attrib.querySelector("a")).toHaveAttribute("tabindex", "-1");
    expect(attrib.querySelector("summary")).toHaveAttribute("tabindex", "-1");
  });
});
