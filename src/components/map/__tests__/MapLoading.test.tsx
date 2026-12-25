import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { MapLoading } from "../MapLoading";
import { withI18n } from "@/i18n/testing";

/**
 * Der Platzhalter der Kartenflaeche: er sagt, dass die Karte kommt, statt eine
 * einfarbige Flaeche zu zeigen (gemessen 25.12.: 2–4 s ohne Strassenbild).
 */
describe("MapLoading", () => {
  it("meldet den Ladezustand in der Sprache der App", () => {
    render(withI18n(<MapLoading />));

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Karte lädt");
    expect(status).toHaveAttribute("aria-live", "polite");
  });

  it("liegt ueber der Karte, nimmt aber keine Klicks weg", () => {
    render(withI18n(<MapLoading />));

    const status = screen.getByRole("status");
    expect(status.className).toContain("absolute");
    expect(status.className).toContain("inset-0");
    expect(status.className).toContain("pointer-events-none");
  });

  it("zeigt das Routenmotiv statt eines Kreisels", () => {
    render(withI18n(<MapLoading />));

    const motiv = document.querySelector(".route-motif");
    expect(motiv).not.toBeNull();
    // Dekorativ: der Zustand steht im Text daneben, nicht in der Animation.
    expect(motiv).toHaveAttribute("aria-hidden", "true");
  });

  it("uebersetzt in jeder Sprache", () => {
    render(withI18n(<MapLoading />, "it"));
    expect(screen.getByRole("status")).toHaveTextContent("Caricamento mappa");
  });
});
