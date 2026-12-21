import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { VehiclePopupCard } from "../VehiclePopupCard";
import type { Vehicle } from "@/domain/vehicle";

/**
 * Inhalt des Fahrzeug-Popups: Linie, Ziel, Verspätung, Stand — als kleine
 * Fakten-Tabelle, nicht als eine Zeile Fließtext (Wunsch 12.11.).
 * Kein Halt: der war zu oft falsch.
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

  it("nutzt die Linien-Badge der Liste in voller Groesse", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    const badge = screen.getByText("313");
    // `LineBadge` ohne `compact`: h-6 / min-w-[34px].
    expect(badge.className).toContain("h-6");
    expect(badge.className).toContain("min-w-[34px]");
  });

  it("stellt die Angaben als beschriftete Fakten dar", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    expect(screen.getByText("map.vehicle")).toBeInTheDocument();
    expect(screen.getByText("map.punctuality")).toBeInTheDocument();
    expect(screen.getByText("map.updated")).toBeInTheDocument();
    expect(screen.getByText(/5318/)).toBeInTheDocument();
    // 18:10:42 UTC = 19:10 in Europe/Rome.
    expect(screen.getByText("19:10")).toBeInTheDocument();
  });

  it("zeigt Verspaetung in Minuten", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    expect(screen.getByText(/map\.minutesLate/)).toBeInTheDocument();
  });

  it("gibt Verfrühungen als positiven Betrag an das Label", () => {
    /*
      `map.minutesEarly` setzt das Minuszeichen selbst ("-{min} min"). Vorher
      bekam es den negativen Wert und zeigte "--2 min" (Deutsch/Italienisch).
    */
    render(<VehiclePopupCard vehicle={{ ...vehicle, delaySec: -120 }} label={label} />);
    expect(screen.getByText('map.minutesEarly:{"min":2}')).toBeInTheDocument();
  });

  it("sagt 'keine Echtzeit', wenn der Feed keine Verspaetung nennt", () => {
    render(<VehiclePopupCard vehicle={{ ...vehicle, delaySec: null }} label={label} />);
    expect(screen.getByText("map.noRealtime")).toBeInTheDocument();
  });

  it("zeigt keinen Halt", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    expect(screen.queryByText(/nextStop|atStopNow/)).not.toBeInTheDocument();
  });

  it("faellt auf das generische Label zurueck, wenn das Ziel fehlt", () => {
    render(<VehiclePopupCard vehicle={{ ...vehicle, direction: "" }} label={label} />);
    expect(screen.getAllByText("map.vehicle").length).toBeGreaterThan(0);
  });

  it("fragt keine Abfahrten an", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<VehiclePopupCard vehicle={vehicle} label={label} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
