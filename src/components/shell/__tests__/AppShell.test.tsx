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
    expect(screen.getByRole("button", { name: "Suche" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Meldungen" })).toBeInTheDocument();
    expect(screen.getByTestId("map")).toBeInTheDocument();
  });

  test("der aktive Tab ist als aktuell markiert", () => {
    render(
      <AppShell tab="meldungen" onTabChange={() => {}} map={<div />}>
        Panel
      </AppShell>,
    );

    expect(screen.getByRole("button", { name: "Meldungen" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Suche" })).not.toHaveAttribute("aria-current");
  });
});
