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
    expect(screen.queryByTestId("install-hint")).toBeNull();
  });

  test("fragt beim ersten Besuch und installiert auf Wunsch", async () => {
    render(withI18n(<InstallPrompt />));
    const event = installEvent("accepted");
    window.dispatchEvent(event);

    expect(await screen.findByTestId("install-hint")).toBeInTheDocument();
    // Chrome würde sonst seinen eigenen Hinweis daneben zeigen.
    expect(event.defaultPrevented).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Installieren" }));
    await waitFor(() => expect(event.prompt).toHaveBeenCalled());
  });

  test("„Später“ merkt sich der Browser — dann kein Hinweis mehr", async () => {
    const { unmount } = render(withI18n(<InstallPrompt />));
    window.dispatchEvent(installEvent());
    expect(await screen.findByTestId("install-hint")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Später" }));
    expect(screen.queryByTestId("install-hint")).toBeNull();
    expect(window.localStorage.getItem("fahrplan-install-hint")).not.toBeNull();

    // Zweiter Aufruf: der Hinweis bleibt weg.
    unmount();
    render(withI18n(<InstallPrompt />));
    window.dispatchEvent(installEvent());
    expect(screen.queryByTestId("install-hint")).toBeNull();
  });
});
