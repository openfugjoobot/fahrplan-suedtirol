import { beforeEach, describe, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { InstallBar } from "../InstallPrompt";
import { INSTALL_CAPTURE } from "../capture";
import { withI18n } from "@/i18n/testing";

/** User-Agent auf iPhone stellen (jsdom meldet sonst einen Browser am Rechner). */
function alsIos() {
  Object.defineProperty(window.navigator, "userAgent", {
    value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1",
    configurable: true,
  });
}

/** Ein `beforeinstallprompt`-Ereignis, wie Chrome es schickt. */
function installEvent() {
  const event = new Event("beforeinstallprompt", { cancelable: true }) as Event & {
    prompt: () => Promise<void>;
  };
  event.prompt = vi.fn(async () => {});
  return event;
}

describe("InstallBar", () => {
  beforeEach(() => {
    window.localStorage.clear();
    // Zwischen den Tests aufräumen: das Fenster lebt weiter, das Ereignis auch.
    delete (window as unknown as Record<string, unknown>).__openclawInstallEvent;
  });

  test("steht unter der Kopfzeile und nennt den Weg über das Browsermenü", () => {
    /*
      Ohne Angebot ist die Aktion nur ein Hinweis, aber die Leiste ist sichtbar.
      Wartet man auf das Ereignis, wirkt die Funktion wie nicht vorhanden.
    */
    render(withI18n(<InstallBar />));
    const leiste = screen.getByTestId("install-bar");
    expect(leiste).toHaveTextContent("Als App installieren");
    expect(leiste.querySelector("[data-action]")?.getAttribute("data-action")).toBe("hint");
    expect(leiste).toHaveTextContent(/Browsermenü/);
  });

  test("der frühe Abgriff hält das Angebot fest, ein Klick öffnet den Dialog", async () => {
    /*
      Wie im Layout: das Skript läuft VOR der App. Deshalb hier ausgewertet,
      dann das Ereignis geworfen und erst danach gerendert.
    */
    // eslint-disable-next-line no-eval
    (0, eval)(INSTALL_CAPTURE);
    render(withI18n(<InstallBar />));
    const event = installEvent();
    await act(async () => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(true);
    const aktion = screen.getByTestId("install-bar").querySelector("[data-action]") as HTMLElement;
    expect(aktion.getAttribute("data-action")).toBe("prompt");
    fireEvent.click(aktion);
    expect(event.prompt).toHaveBeenCalledOnce();
  });

  test("auf iOS nennt sie den Teilen-Weg", () => {
    alsIos();
    render(withI18n(<InstallBar />));
    expect(screen.getByTestId("install-bar")).toHaveTextContent(/Teilen/);
  });

  test("die X-Taste schafft eine Woche Ruhe", () => {
    const { unmount } = render(withI18n(<InstallBar />));
    const schliessen = screen.getByTestId("install-bar").querySelector("button:last-of-type") as HTMLElement;
    fireEvent.click(schliessen);
    expect(screen.queryByTestId("install-bar")).toBeNull();
    expect(window.localStorage.getItem("fahrplan:install-bar")).not.toBeNull();

    unmount();
    render(withI18n(<InstallBar />));
    expect(screen.queryByTestId("install-bar")).toBeNull();
  });
});
