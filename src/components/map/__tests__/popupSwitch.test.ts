import { describe, expect, it, vi } from "vitest";
import { createPopupSwitch } from "../popupSwitch";

/**
 * Haltestellen- und Fahrzeug-Popup dürfen nie gleichzeitig offen sein
 * (gemeldet 12.11.).
 */
describe("createPopupSwitch", () => {
  it("schliesst das Haltestellen-Popup, wenn ein Fahrzeug aufgeht", () => {
    const sw = createPopupSwitch();
    const closeStop = vi.fn();
    const closeVehicle = vi.fn();
    sw.claim("stop", closeVehicle);
    sw.claim("vehicle", closeStop);
    expect(closeStop).toHaveBeenCalledTimes(1);
    expect(sw.owner()).toBe("vehicle");
  });

  it("schliesst das Fahrzeug-Popup, wenn eine Haltestelle aufgeht", () => {
    const sw = createPopupSwitch();
    const closeVehicle = vi.fn();
    sw.claim("vehicle", vi.fn());
    sw.claim("stop", closeVehicle);
    expect(closeVehicle).toHaveBeenCalledTimes(1);
    expect(sw.owner()).toBe("stop");
  });

  it("schliesst nichts, wenn die eigene Art nur neu aufgeht", () => {
    const sw = createPopupSwitch();
    const close = vi.fn();
    sw.claim("stop", close);
    sw.claim("stop", close);
    expect(close).not.toHaveBeenCalled();
  });

  it("gibt den Besitz nur frei, wenn es der eigene ist", () => {
    const sw = createPopupSwitch();
    sw.claim("vehicle", vi.fn());
    sw.release("stop");
    expect(sw.owner()).toBe("vehicle");
    sw.release("vehicle");
    expect(sw.owner()).toBeNull();
  });
});
