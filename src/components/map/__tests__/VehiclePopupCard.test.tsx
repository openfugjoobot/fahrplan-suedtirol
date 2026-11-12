import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { VehiclePopupCard } from "../VehiclePopupCard";
import type { Vehicle } from "@/domain/vehicle";

/**
 * Inhalt des Fahrzeug-Popups: Linie, Ziel, Fahrzeugnummer, Verspätung, Stand.
 * NUR der Halt ist raus (Wunsch 12.11.) — der war zu oft falsch. Verspätung
 * und Stand kommen aus demselben Feed und bleiben drin.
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

  it("benutzt die Linien-Badge der Abfahrtsliste, keine eigene Kopie", () => {
    // Die Wurzel der Badge traegt keine `vehicle-popup__*`-Klasse; das Badge
    // selbst ist `LineBadge` mit Bus-/Zug-Symbol und Liniennummer.
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    const badge = screen.getByText("313");
    expect(badge.tagName).toBe("SPAN");
    expect(badge.className).toContain("rounded-[var(--radius-badge)]");
    expect(badge.className).toContain("font-extrabold");
  });

  it("zeigt die Fahrzeugnummer klein — mit Token-Klasse, nicht Tailwind", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    const number = screen.getByText(/5318/);
    expect(number.className).toContain("vehicle-popup__number");
  });

  it("zeigt keinen Halt", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    expect(screen.queryByText(/nextStop|atStopNow/)).not.toBeInTheDocument();
  });

  it("zeigt Verspaetung und Stand", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    expect(screen.getByText(/map\.minutesLate/)).toBeInTheDocument();
    // 18:10:42 UTC = 19:10 in Europe/Rome.
    expect(screen.getByText(/19:10/)).toBeInTheDocument();
  });

  it("sagt 'keine Echtzeit', wenn der Feed keine Verspaetung nennt", () => {
    render(<VehiclePopupCard vehicle={{ ...vehicle, delaySec: null }} label={label} />);
    expect(screen.getByText("map.noRealtime")).toBeInTheDocument();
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
