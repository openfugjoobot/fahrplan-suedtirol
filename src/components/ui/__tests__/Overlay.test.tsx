import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Overlay } from "../Overlay";

/**
 * Der Scrim ist ab hier die einzige Stelle, an der eine Maske entsteht.
 * Vorher bauten Filter und Fahrpreise ihn jeweils selbst nach — mit
 * `bg-black/30`, eigener `z`-Lage und eigenem Klick-Handler, waehrend Liste,
 * Detail und Meldungen ohne Maske dastanden.
 */
describe("Overlay", () => {
  it("fängt Klicks der Karte ab", () => {
    render(
      <Overlay ariaLabel="Test" onClose={vi.fn()}>
        <p>Inhalt</p>
      </Overlay>,
    );
    // Traegt den Marker der Overlay-Ebene: in TimetableApp fangen nur Elemente
    // mit `data-map-overlay` Klicks ab, alles andere bleibt fuer die Karte offen.
    const dialog = screen.getByRole("dialog", { name: "Test" });
    expect(dialog.closest("[data-map-overlay]")).toBeTruthy();
  });

  it("schliesst bei Tipp neben dem Inhalt", async () => {
    const onClose = vi.fn();
    render(
      <Overlay ariaLabel="Test" onClose={onClose}>
        <p>Inhalt</p>
      </Overlay>,
    );
    await userEvent.click(screen.getByTestId("overlay-scrim"));
    expect(onClose).toHaveBeenCalled();
  });

  it("behaelt den Inhalt bei Tipp darauf", async () => {
    const onClose = vi.fn();
    render(
      <Overlay ariaLabel="Test" onClose={onClose}>
        <p>Inhalt</p>
      </Overlay>,
    );
    await userEvent.click(screen.getByText("Inhalt"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("schliesst mit Escape", async () => {
    const onClose = vi.fn();
    render(
      <Overlay ariaLabel="Test" onClose={onClose}>
        <p>Inhalt</p>
      </Overlay>,
    );
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("sperrt das Hintergrund-Scrollen", () => {
    render(
      <Overlay ariaLabel="Test" onClose={vi.fn()}>
        <p>Inhalt</p>
      </Overlay>,
    );
    expect(document.body.style.overflow).toBe("hidden");
  });
});
