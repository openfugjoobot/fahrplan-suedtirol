import { describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { Sheet } from "../Sheet";
import { withI18n } from "@/i18n/testing";

/** `Sheet` erwartet Sprache (Schließen-Beschriftungen kommen von außen). */
function mitSprache(ui: React.ReactElement) {
  return withI18n(ui);
}

function Dialog({ modal }: { modal: boolean }) {
  const [offen, setOffen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOffen(true)}>
        Verbindung öffnen
      </button>
      {offen && (
        <Sheet role="dialog" ariaLabel="Verbindungsdetails" modal={modal} onClose={() => setOffen(false)}>
          <button type="button">Details schließen</button>
          <button type="button">Teilen</button>
        </Sheet>
      )}
    </div>
  );
}

describe("Sheet als Dialog", () => {
  test("Escape schließt und gibt den Fokus an den Auslöser zurück", async () => {
    /*
      Vorher stand nur `aria-modal="true"` an der Fläche: Escape schloss
      nichts, und nach dem Schließen lag der Fokus auf `<body>` (gemessen
      07.12.).
    */
    render(mitSprache(<Dialog modal />));
    const ausloeser = screen.getByRole("button", { name: "Verbindung öffnen" });
    ausloeser.focus();
    fireEvent.click(ausloeser);

    const dialog = await screen.findByRole("dialog", { name: "Verbindungsdetails" });
    expect(dialog).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.activeElement).toBe(ausloeser);
  });

  test("modal: Fokus wandert hinein und wird mit Tab gehalten", async () => {
    render(mitSprache(<Dialog modal />));
    fireEvent.click(screen.getByRole("button", { name: "Verbindung öffnen" }));

    const ziel = await screen.findByRole("button", { name: "Details schließen" });
    // Der erste Fokussierbare im Dialog ist die Landestelle.
    await waitFor(() => expect(document.activeElement).toBe(ziel));

    const teilen = screen.getByRole("button", { name: "Teilen" });
    teilen.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    // Vom letzten zurück zum ersten — der Fokus verlässt den Dialog nicht.
    expect(document.activeElement).toBe(ziel);

    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(teilen);
  });

  test("nicht modal: kein Fokustrap (Detail steht neben der Liste)", async () => {
    render(mitSprache(<Dialog modal={false} />));
    const ausloeser = screen.getByRole("button", { name: "Verbindung öffnen" });
    ausloeser.focus();
    fireEvent.click(ausloeser);
    await screen.findByRole("dialog", { name: "Verbindungsdetails" });

    // Der Fokus bleibt, wo er war — man muss zwischen Liste und Detail wechseln können.
    expect(document.activeElement).toBe(ausloeser);
    const dialog = screen.getByRole("dialog");
    const teilen = screen.getByRole("button", { name: "Teilen" });
    teilen.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(teilen);
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  test("aria-modal steht nur an echten modalen Dialogen", async () => {
    const { unmount } = render(mitSprache(<Dialog modal />));
    fireEvent.click(screen.getByRole("button", { name: "Verbindung öffnen" }));
    expect(await screen.findByRole("dialog")).toHaveAttribute("aria-modal", "true");
    unmount();

    render(mitSprache(<Dialog modal={false} />));
    fireEvent.click(screen.getByRole("button", { name: "Verbindung öffnen" }));
    expect(await screen.findByRole("dialog")).not.toHaveAttribute("aria-modal");
  });

  test("Escape bei zwei Dialogen schließt nur den obersten", async () => {
    const aussen = vi.fn();
    const innen = vi.fn();
    render(
      mitSprache(
        <div>
          <Sheet role="dialog" ariaLabel="Aussen" modal onClose={aussen}>
            <button type="button">A</button>
          </Sheet>
          <Sheet role="dialog" ariaLabel="Innen" modal onClose={innen}>
            <button type="button">B</button>
          </Sheet>
        </div>,
      ),
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(innen).toHaveBeenCalledTimes(1);
    expect(aussen).not.toHaveBeenCalled();
  });
});
