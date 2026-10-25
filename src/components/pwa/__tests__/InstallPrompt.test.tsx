import { beforeEach, describe, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { InstallMenuItem } from "../InstallPrompt";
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

describe("InstallMenuItem", () => {
  beforeEach(() => {
    // Zwischen den Tests aufräumen: das Fenster lebt weiter, das Ereignis auch.
    delete (window as unknown as Record<string, unknown>).__openclawInstallEvent;
  });

  test("ohne Installationsangebot steht dort der Weg über das Browsermenü", () => {
    /*
      Der Eintrag ist immer sichtbar. Wartet man damit auf das Ereignis des
      Browsers, wirkt die Funktion wie nicht vorhanden (genau die Rückmeldung
      „ich sehe es noch nicht").
    */
    render(withI18n(<InstallMenuItem />));
    const eintrag = screen.getByRole("menuitem");
    expect(eintrag).toHaveAttribute("data-action", "hint");
    expect(eintrag).toHaveTextContent(/Browsermenü/);
  });

  test("der frühe Abgriff hält das Angebot fest, ein Klick öffnet den Dialog", async () => {
    /*
      Wie im Layout: das Skript läuft VOR der App. Deshalb hier ausgewertet,
      dann das Ereignis geworfen und erst danach gerendert.
    */
    // eslint-disable-next-line no-eval
    (0, eval)(INSTALL_CAPTURE);
    render(withI18n(<InstallMenuItem />));
    const event = installEvent();
    await act(async () => {
      window.dispatchEvent(event);
    });

    // `preventDefault` ist Absicht: nur so kann unser Eintrag den Dialog öffnen.
    expect(event.defaultPrevented).toBe(true);
    const eintrag = screen.getByRole("menuitem");
    expect(eintrag).toHaveTextContent("Als App installieren");

    fireEvent.click(eintrag);
    expect(event.prompt).toHaveBeenCalledOnce();
  });

  test("auf iOS steht der Weg über das Teilen-Menü darunter", () => {
    alsIos();
    render(withI18n(<InstallMenuItem />));
    const eintrag = screen.getByRole("menuitem");
    expect(eintrag).toHaveAttribute("data-action", "hint");
    expect(eintrag).toHaveTextContent(/Teilen/);
  });
});
