import { act, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { BACK_STATE_KEY, backStackZuruecksetzen } from "@/lib/backStack";
import { useBackLayer } from "../useBackLayer";

/** Minimale Ansicht mit einer Ebene — Zurueck soll sie schliessen. */
function Ebene() {
  const [offen, setOffen] = useState(false);
  useBackLayer("meldungen", offen, () => setOffen(false));
  return (
    <div>
      <button type="button" onClick={() => setOffen(true)}>
        Meldungen oeffnen
      </button>
      {offen && (
        <div role="dialog">
          <p>Meldungen</p>
          <button type="button" onClick={() => setOffen(false)}>
            Meldungen schliessen
          </button>
        </div>
      )}
    </div>
  );
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function marker(): unknown {
  return (window.history.state as Record<string, unknown> | null)?.[BACK_STATE_KEY];
}

describe("useBackLayer", () => {
  beforeEach(async () => {
    backStackZuruecksetzen();
    window.history.pushState({ start: true }, "");
    await tick();
  });

  it("schliesst die Ansicht bei Zurueck und laesst die Seite stehen", async () => {
    render(<Ebene />);

    await act(async () => {
      screen.getByRole("button", { name: "Meldungen oeffnen" }).click();
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(marker()).toBe("meldungen");

    await act(async () => {
      window.history.back();
    });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(marker()).toBeUndefined();
  });

  it("verbraucht beim Schliessen per Knopf genau einen Eintrag", async () => {
    render(<Ebene />);

    await act(async () => {
      screen.getByRole("button", { name: "Meldungen oeffnen" }).click();
    });
    expect(marker()).toBe("meldungen");

    // Ein weiterer Klick auf denselben Zustand darf keinen zweiten Eintrag anlegen.
    await act(async () => {
      screen.getByRole("button", { name: "Meldungen oeffnen" }).click();
    });
    expect(marker()).toBe("meldungen");

    await act(async () => {
      screen.getByRole("button", { name: "Meldungen schliessen" }).click();
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // Genau EIN Schritt zurueck: der naechste Zurueck-Tipp verlaesst die Seite.
    expect(marker()).toBeUndefined();
  });
});
