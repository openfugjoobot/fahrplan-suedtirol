import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InstallPrompt } from "../InstallPrompt";
import { withI18n } from "@/i18n/testing";

/** Ein `beforeinstallprompt`-Ereignis, wie Chrome es schickt. */
function installEvent(outcome: "accepted" | "dismissed" = "accepted") {
  const event = new Event("beforeinstallprompt", { cancelable: true }) as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  };
  event.prompt = vi.fn(async () => {});
  event.userChoice = Promise.resolve({ outcome });
  return event;
}

describe("InstallPrompt", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test("zeigt nichts, solange der Browser die Installation nicht anbietet", () => {
    render(withI18n(<InstallPrompt />));
    expect(screen.queryByRole("button", { name: /installieren/i })).toBeNull();
  });

  test("fragt beim ersten Besuch und installiert auf Wunsch", async () => {
    render(withI18n(<InstallPrompt />));
    const event = installEvent("accepted");
    window.dispatchEvent(event);

    const knopf = await screen.findByRole("button", { name: /installieren/i });
    // Chrome würde sonst seinen eigenen Hinweis daneben zeigen.
    expect(event.defaultPrevented).toBe(true);

    await userEvent.click(knopf);
    await waitFor(() => expect(event.prompt).toHaveBeenCalled());
  });

  test("der Hinweis lässt sich wegtippen, dann ist eine Woche Ruhe", async () => {
    const { unmount } = render(withI18n(<InstallPrompt />));
    window.dispatchEvent(installEvent());
    const knopf = await screen.findByRole("button", { name: /installieren/i });
    expect(knopf).toBeInTheDocument();

    // Die X-Taste liegt direkt neben dem Knopf in derselben Pille.
    const weg = knopf.parentElement?.querySelector("button:last-of-type") as HTMLElement;
    await userEvent.click(weg);
    expect(screen.queryByRole("button", { name: /installieren/i })).toBeNull();
    expect(window.localStorage.getItem("fahrplan:install-hint")).not.toBeNull();

    // Zweiter Aufruf: der Hinweis bleibt weg.
    unmount();
    render(withI18n(<InstallPrompt />));
    window.dispatchEvent(installEvent());
    expect(screen.queryByRole("button", { name: /installieren/i })).toBeNull();
  });
});
