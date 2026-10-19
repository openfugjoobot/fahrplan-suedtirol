import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DetailRail } from "../DetailRail";
import type { Connection } from "@/domain/connection";

const connection: Connection = {
  depart: "11:35",
  arrive: "12:15",
  duration: "00:40",
  interchange: 0,
  legs: [
    {
      line: "R 17149",
      product: "Regionalzug",
      destination: "Meran",
      durationMin: 40,
      departure: { name: "Bozen, Bahnhof", platform: "4", planned: "11:35", realtime: "11:35", punctuality: { kind: "known", delayMin: 0 }, cancelled: false },
      arrival: { name: "Meran, Bahnhof", platform: "1", planned: "12:15", realtime: "12:15", punctuality: { kind: "known", delayMin: 0 }, cancelled: false },
      intermediate: ["Bozen Süd", "Leifers", "Auer"],
    },
  ],
};

describe("DetailRail", () => {
  it("renders departure and arrival stops", () => {
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    expect(screen.getByText("Bozen, Bahnhof")).toBeInTheDocument();
    expect(screen.getByText("Meran, Bahnhof")).toBeInTheDocument();
  });

  it("expands the intermediate stops", async () => {
    render(<DetailRail connection={connection} onClose={vi.fn()} />);
    expect(screen.queryByText("Leifers")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /3 Zwischenhalte anzeigen/ }));
    expect(screen.getByText("Leifers")).toBeInTheDocument();
  });

  it("closes through the button", async () => {
    const onClose = vi.fn();
    render(<DetailRail connection={connection} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: /Details schließen/ }));
    expect(onClose).toHaveBeenCalled();
  });
});
