import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ConnectionCard } from "../ConnectionCard";
import type { Connection } from "@/domain/connection";

const base: Connection = {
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
      departure: { name: "Bozen, Bahnhof", platform: "1A", planned: "11:35", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
      arrival: null,
      intermediate: [],
    },
  ],
};

describe("ConnectionCard", () => {
  it("never claims punctuality without realtime", () => {
    render(<ConnectionCard connection={base} selected={false} onSelect={vi.fn()} />);
    expect(screen.queryByText("pünktlich")).toBeNull();
    expect(screen.getByText("keine Echtzeit")).toBeInTheDocument();
  });

  it("shows a known delay", () => {
    const delayed: Connection = {
      ...base,
      legs: [{ ...base.legs[0], departure: { ...base.legs[0].departure!, realtime: "11:38", punctuality: { kind: "known", delayMin: 3 } } }],
    };
    render(<ConnectionCard connection={delayed} selected={false} onSelect={vi.fn()} />);
    expect(screen.getByText("+3 min")).toBeInTheDocument();
  });

  it("marks the selected card", () => {
    render(<ConnectionCard connection={base} selected onSelect={vi.fn()} />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  });
});
