import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { AppShell } from "../AppShell";

describe("AppShell", () => {
  test("Marke und Navigation sind sichtbar, die Karte liegt dahinter", () => {
    render(
      <AppShell tab="verbindung" onTabChange={() => {}} map={<div data-testid="map" />}>
        Panel
      </AppShell>,
    );

    expect(screen.getByTestId("brand")).toHaveTextContent("fahrplan·südtirol");
    expect(screen.getByRole("navigation", { name: "Hauptmenü" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abfahrten" })).toBeInTheDocument();
    expect(screen.getByTestId("map")).toBeInTheDocument();
  });

  test("der aktive Tab ist als aktuell markiert", () => {
    render(
      <AppShell tab="abfahrten" onTabChange={() => {}} map={<div />}>
        Panel
      </AppShell>,
    );

    expect(screen.getByRole("button", { name: "Abfahrten" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Verbindungen" })).not.toHaveAttribute("aria-current");
  });
});
