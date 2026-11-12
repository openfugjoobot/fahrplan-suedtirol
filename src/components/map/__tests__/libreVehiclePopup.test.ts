import { describe, expect, it, vi, beforeEach } from "vitest";
import type { Vehicle } from "@/domain/vehicle";

/**
 * Hülle des Fahrzeug-Popups: genau ein React-Root, der beim Nachführen
 * erhalten bleibt (kein Neuaufbau je 5-s-Tick), und ein `setLngLat` mit der
 * neuen Position.
 */

const roots: Array<{ render: ReturnType<typeof vi.fn>; unmount: ReturnType<typeof vi.fn> }> = [];
const popups: Array<{
  setLngLat: ReturnType<typeof vi.fn>;
  addTo: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  once: ReturnType<typeof vi.fn>;
  options: unknown;
}> = [];

vi.mock("react-dom/client", async () => {
  const actual = await vi.importActual<typeof import("react-dom/client")>("react-dom/client");
  return {
    ...actual,
    createRoot: () => {
      const root = { render: vi.fn(), unmount: vi.fn() };
      roots.push(root);
      return root;
    },
  };
});

vi.mock("maplibre-gl", async () => {
  const actual = await vi.importActual<typeof import("maplibre-gl")>("maplibre-gl");
  class Popup {
    chain = { setLngLat: null as unknown, setDOMContent: null as unknown };
    setLngLat = vi.fn(() => this);
    setDOMContent = vi.fn(() => this);
    addTo = vi.fn(() => this);
    remove = vi.fn();
    once = vi.fn();
    options: unknown;
    constructor(options: unknown) {
      this.options = options;
      popups.push(this);
    }
  }
  return { ...actual, Popup };
});

import { openVehiclePopup } from "../libreVehiclePopup";
import { Popup } from "maplibre-gl";

const vehicle: Vehicle = {
  id: "v1",
  line: "313",
  direction: "Pflersch",
  operator: "RAI",
  vehicleRef: "5318",
  lat: 46.9,
  lon: 11.4,
  delaySec: 30,
  nextStopRef: "it:22021:1391:0:7939",
  atStop: false,
  recordedAt: "2026-11-11T18:10:42Z",
  train: false,
};

const map = {
  addControl: vi.fn(),
} as unknown as import("maplibre-gl").Map;

const label = ((key: string) => key) as Parameters<typeof openVehiclePopup>[2]["label"];

describe("openVehiclePopup", () => {
  beforeEach(() => {
    roots.length = 0;
    popups.length = 0;
    vi.mocked(Popup).mockClear?.();
  });

  it("nutzt dieselbe Huelle wie das Haltestellen-Popup", () => {
    openVehiclePopup(map, vehicle, { label, following: false, onToggleFollow: () => {} });
    expect(popups[0].options).toMatchObject({ closeButton: false, offset: 14, className: "stop-popup" });
  });

  it("setzt die Position des Fahrzeugs", () => {
    openVehiclePopup(map, vehicle, { label, following: false, onToggleFollow: () => {} });
    expect(popups[0].setLngLat).toHaveBeenCalledWith([11.4, 46.9]);
  });

  it("fuehrt beim Update nach, ohne einen zweiten Root", () => {
    const handle = openVehiclePopup(map, vehicle, { label, following: false, onToggleFollow: () => {} });
    handle.update({ ...vehicle, lat: 46.91, lon: 11.41 });
    expect(roots).toHaveLength(1);
    expect(roots[0].render).toHaveBeenCalledTimes(2);
    expect(popups[0].setLngLat).toHaveBeenLastCalledWith([11.41, 46.91]);
    expect(roots[0].unmount).not.toHaveBeenCalled();
  });

  it("raeumt beim Schliessen Root und Popup ab, auch doppelt gerufen", () => {
    const handle = openVehiclePopup(map, vehicle, { label, following: false, onToggleFollow: () => {} });
    handle.close();
    handle.close();
    expect(roots[0].unmount).toHaveBeenCalledTimes(1);
    expect(popups[0].remove).toHaveBeenCalledTimes(1);
  });
});
