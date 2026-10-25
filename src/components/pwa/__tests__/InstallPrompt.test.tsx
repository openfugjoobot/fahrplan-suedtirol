import { describe, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { InstallMenuItem } from "../InstallPrompt";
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
  test("ohne Installationsangebot und ohne iOS erscheint kein Eintrag", () => {
    /*
      Ein Eintrag, der nichts auslösen kann, wäre schlimmer als keiner: das
      Menü soll nur zeigen, was auch funktioniert.
    */
    render(withI18n(<InstallMenuItem />));
    expect(screen.queryByRole("menuitem")).toBeNull();
  });

  test("hält das Angebot fest und öffnet den Systemdialog auf Klick", async () => {
    render(withI18n(<InstallMenuItem />));
    const event = installEvent();
    // In `act`: der Zustandswechsel kommt aus einem DOM-Ereignis, nicht aus React.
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
