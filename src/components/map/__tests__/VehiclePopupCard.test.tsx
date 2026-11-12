import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { VehiclePopupCard } from "../VehiclePopupCard";
import type { Vehicle } from "@/domain/vehicle";

/**
 * Inhalt des Fahrzeug-Popups. Zeigt nur, was der Feed verlässlich liefert:
 * Linie, Ziel, Fahrzeugnummer (Wunsch 12.11.). Halt, Verspätung und Stand
 * sind raus — der Halt aus dem Fahrzeug-Feed war zu oft falsch.
 */
const vehicle: Vehicle = {
  id: "111126_RAI_313_x:27",
  line: "313",
  direction: "Pflersch Val di Fleres",
  operator: "RAI",
  vehicleRef: "5318",
  lat: 46.9176,
  lon: 11.4442,
  delaySec: 30,
  nextStopRef: "it:22021:1391:0:7939",
  atStop: false,
  recordedAt: "2026-11-11T18:10:42.647Z",
  train: false,
};

const label = ((key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${JSON.stringify(params)}` : key) as Parameters<typeof VehiclePopupCard>[0]["label"];

describe("VehiclePopupCard", () => {
  it("zeigt Linie und Ziel", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    expect(screen.getByText("313")).toBeInTheDocument();
    expect(screen.getByText("Pflersch Val di Fleres")).toBeInTheDocument();
  });

  it("zeigt die Fahrzeugnummer klein — mit Token-Klasse, nicht Tailwind", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    const number = screen.getByText(/5318/);
    expect(number.className).toContain("vehicle-popup__number");
  });

  it("zeigt keinen Halt, keine Verspaetung, keinen Stand", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    expect(screen.queryByText(/nextStop|atStopNow/)).not.toBeInTheDocument();
    expect(screen.queryByText(/punctuality|minutesLate|noRealtime/)).not.toBeInTheDocument();
    expect(screen.queryByText(/recordedAt/)).not.toBeInTheDocument();
  });

  it("faellt auf das generische Label zurueck, wenn das Ziel fehlt", () => {
    render(<VehiclePopupCard vehicle={{ ...vehicle, direction: "" }} label={label} />);
    expect(screen.getByText("map.vehicle")).toBeInTheDocument();
  });

  it("fragt keine Abfahrten an", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
