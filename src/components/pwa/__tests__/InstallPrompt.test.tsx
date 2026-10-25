import { beforeEach, describe, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { InstallPrompt } from "../InstallPrompt";
import { withI18n } from "@/i18n/testing";

/** User-Agent auf iPhone stellen (jsdom meldet sonst einen Browser am Rechner). */
function alsIos() {
  Object.defineProperty(window.navigator, "userAgent", {
    value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1",
    configurable: true,
  });
}

/** Hinweis erscheint erst nach kurzer Wartezeit: Uhr vorstellen. */
async function wartenBisSichtbar() {
  // In `act`, sonst sieht React den Zustandswechsel aus dem Timer nicht.
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3100);
  });
}

describe("InstallPrompt", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });

  test("fängt das Systemangebot NICHT ab, damit der Browser seinen Hinweis zeigt", () => {
    /*
      Unser eigener Dialog ist weg. Würden wir `preventDefault` aufrufen, bliebe
      der Hinweis von Chrome und Android aus und es käme gar keiner.
    */
    render(withI18n(<InstallPrompt />));
    const event = new Event("beforeinstallprompt", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    // Und wir zeigen selbst nichts.
    expect(screen.queryByTestId("ios-install-hint")).toBeNull();
  });

  test("auf iOS kommt der Hinweis als leiser Streifen, nicht sofort", async () => {
    alsIos();
    render(withI18n(<InstallPrompt />));
    expect(screen.queryByTestId("ios-install-hint")).toBeNull();

    await wartenBisSichtbar();
    expect(screen.getByTestId("ios-install-hint")).toBeInTheDocument();
  });

  test("der Streifen lässt sich wegtippen, dann ist einen Monat Ruhe", async () => {
    alsIos();
    const { unmount } = render(withI18n(<InstallPrompt />));
    await wartenBisSichtbar();
    const streifen = screen.getByTestId("ios-install-hint");

    fireEvent.click(streifen.querySelector("button") as HTMLElement);
    expect(screen.queryByTestId("ios-install-hint")).toBeNull();
    expect(window.localStorage.getItem("fahrplan:install-hint")).not.toBeNull();

    // Zweiter Aufruf: bleibt weg.
    unmount();
    render(withI18n(<InstallPrompt />));
    await wartenBisSichtbar();
    expect(screen.queryByTestId("ios-install-hint")).toBeNull();
  });
});
