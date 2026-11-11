import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { VehiclePopupCard } from "../VehiclePopupCard";
import type { Vehicle } from "@/domain/vehicle";

/**
 * Inhalt des Fahrzeug-Popups: Linie und Ziel tragen die Aussage, alles andere
 * ordnet sich unter. Keine Abfahrtsliste — das ist die Entscheidung vom
 * 11.11.: Fahrzeug-Popup zeigt die Fahrt, nicht den Halt.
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
    render(
      <VehiclePopupCard
        vehicle={vehicle}
        label={label}
        locale="de"
        stopName="Ried (Sterzing), Abzweigung Ried"
      />,
    );
    expect(screen.getByText("313")).toBeInTheDocument();
    expect(screen.getByText("Pflersch Val di Fleres")).toBeInTheDocument();
  });

  it("zeigt die Fahrzeugnummer klein", () => {
    render(
      <VehiclePopupCard vehicle={vehicle} label={label} locale="de" stopName={null} />,
    );
    const number = screen.getByText(/5318/);
    expect(number.className).toContain("text-[10px]");
  });

  it("zeigt den Halt, wenn einer bekannt ist", () => {
    render(
      <VehiclePopupCard
        vehicle={vehicle}
        label={label}
        locale="de"
        stopName="Ried (Sterzing), Abzweigung Ried"
      />,
    );
    expect(screen.getByText("Ried (Sterzing), Abzweigung Ried")).toBeInTheDocument();
    // Nicht am Halt → "nächster Halt", nicht "am Halt".
    expect(screen.getByText("map.nextStop")).toBeInTheDocument();
    expect(screen.queryByText("map.atStopNow")).not.toBeInTheDocument();
  });

  it("sagt \"am Halt\", wenn das Fahrzeug dort steht", () => {
    render(
      <VehiclePopupCard
        vehicle={{ ...vehicle, atStop: true }}
        label={label}
        locale="de"
        stopName="Bozen, Eurac"
      />,
    );
    expect(screen.getByText("map.atStopNow")).toBeInTheDocument();
  });

  it("laesst die Haltzeile weg, wenn der Name fehlt", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} locale="de" stopName={null} />);
    expect(screen.queryByText("map.atStopNow", { exact: false })).not.toBeInTheDocument();
  });

  it("fragt keine Abfahrten an", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<VehiclePopupCard vehicle={vehicle} label={label} locale="de" stopName="X" />);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("zeigt Verspaetung in Minuten", () => {
    render(<VehiclePopupCard vehicle={vehicle} label={label} locale="de" stopName={null} />);
    // 30 s runden auf "+1" — gerundet wie in der Abfahrtsliste.
    expect(screen.getByText(/\+1/)).toBeInTheDocument();
  });

  it("zeigt keine Verspaetung, wenn der Feed keine nennt", () => {
    render(
      <VehiclePopupCard
        vehicle={{ ...vehicle, delaySec: null }}
        label={label}
        locale="de"
        stopName={null}
      />,
    );
    expect(screen.queryByText(/\+1/)).not.toBeInTheDocument();
    expect(screen.getByText("map.noRealtime", { exact: false })).toBeInTheDocument();
  });
});
