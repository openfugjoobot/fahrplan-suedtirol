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
    map: { getCanvas: () => canvas, getContainer: () => container } as unknown as ml.Map,
    canvas,
    container,
  };
}

describe("hideMapFurniture", () => {
  it("nimmt Maßstab, Attribution und Kartenknöpfe aus dem Accessibility-Baum", () => {
    const { map, canvas, container } = fakeMap();
    hideMapFurniture(map);

    expect(canvas).toHaveAttribute("aria-hidden", "true");
    expect(canvas.tabIndex).toBe(-1);

    for (const el of container.querySelectorAll(".maplibregl-ctrl-scale, .maplibregl-ctrl-attrib, .maplibregl-ctrl-group")) {
      expect(el).toHaveAttribute("aria-hidden", "true");
    }
    // Fokussierbares Zubehör fliegt aus der Tab-Reihenfolge (aria-hidden-focus).
    expect(container.querySelector("summary")).toHaveAttribute("tabindex", "-1");
    expect(container.querySelector(".maplibregl-ctrl-attrib a")).toHaveAttribute("tabindex", "-1");
    expect(container.querySelector(".maplibregl-ctrl-group button")).toHaveAttribute("tabindex", "-1");
  });

  it("lässt Popups und ihre Knöpfe lesbar", () => {
    const { map, container } = fakeMap();
    hideMapFurniture(map);

    const popup = container.querySelector(".maplibregl-popup")!;
    expect(popup).not.toHaveAttribute("aria-hidden");
    expect(popup.querySelector("button")).not.toHaveAttribute("tabindex");
  });
});
