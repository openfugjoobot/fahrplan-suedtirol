import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CompanionEvent, CompanionPlan, CompanionState } from "@/domain/companion";
import { initialCompanionState } from "@/domain/companion";
import { withI18n } from "@/i18n/testing";
import { CompanionBar } from "../CompanionBar";
import type { CompanionController } from "@/hooks/useCompanion";

const NOW = 1_700_000_000_000;

const plan: CompanionPlan = {
  id: "plan-1",
  createdAt: NOW,
  origin: { id: "a", name: "Bozen, Bahnhof" },
  destination: { id: "b", name: "Meran, Bahnhof" },
  legs: [
    {
      index: 0,
      line: "201",
      direction: "Meran",
      product: "Bus",
      mot: "5",
      from: { id: "a", name: "Bozen, Bahnhof", planned: "10:05" },
      to: { id: "b", name: "Meran, Bahnhof", planned: "10:40" },
    },
  ],
  leadMinutes: 5,
  alightStopsBefore: 2,
  noticeKeys: [],
};

const event: CompanionEvent = {
  key: "plan-1:0:board-soon:lead",
  kind: "board-soon",
  legIndex: 0,
  at: NOW,
  data: { line: "201", stop: "Bozen, Bahnhof", platform: "C", minutes: 5, time: "10:05" },
};

function controller(overrides: Partial<CompanionController> = {}): CompanionController {
  const state: CompanionState = initialCompanionState(plan, NOW);
  return {
    plan,
    state,
    leg: plan.legs[0],
    lastEvent: event,
    error: false,
    start: vi.fn(),
    startFromDeparture: vi.fn(),
    stop: vi.fn(),
    correct: vi.fn(),
    ...overrides,
  };
}

describe("CompanionBar", () => {
  it("zeigt das naechste Ereignis und oeffnet die Details", async () => {
    const onOpen = vi.fn();
    const stop = vi.fn();
    render(withI18n(<CompanionBar controller={controller({ stop })} onOpen={onOpen} />));

    expect(screen.getByText("In 5 Min: 201")).toBeInTheDocument();
    expect(screen.getByText("Bozen, Bahnhof, Steig C · 10:05")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Fahrtbegleiter öffnen/ }));
    expect(onOpen).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole("button", { name: "Begleiter beenden" }));
    expect(stop).toHaveBeenCalledOnce();
  });

  it("faellt ohne Ereignis auf die Phase zurueck", () => {
    render(withI18n(<CompanionBar controller={controller({ lastEvent: null })} onOpen={() => {}} />));
    expect(screen.getByText("Vor dem Einstieg")).toBeInTheDocument();
  });
});
