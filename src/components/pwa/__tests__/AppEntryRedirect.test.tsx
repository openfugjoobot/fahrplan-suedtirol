import { afterEach, describe, expect, test, vi } from "vitest";
import { render } from "@testing-library/react";
import { AppEntryRedirect } from "../AppEntryRedirect";

const replace = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

/** `display-mode: standalone` — das Fenster laeuft als installierte App. */
function alsApp() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("standalone"),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
}

/** Adresse setzen, ohne die Seite neu zu laden. */
function adresse(url: string) {
  window.history.replaceState({}, "", url);
}

describe("AppEntryRedirect", () => {
  afterEach(() => {
    replace.mockClear();
    vi.unstubAllGlobals();
    adresse("/de/landing");
  });

  test("installierte App: sofort in die Auskunft", () => {
    alsApp();
    render(<AppEntryRedirect href="/de/fahrplan" />);

    expect(replace).toHaveBeenCalledWith("/de/fahrplan");
  });

  test("aus der App heraus geoeffnet (`browse`): bleiben, wo man ist", () => {
    /*
      „Über diese App“ in den Einstellungen oeffnet die Landing Page in einem
      neuen Tab. Auf iOS laeuft der wieder als App-Fenster — ohne diesen
      Ausstieg waere die Seite sofort wieder weg (Wunsch 24.12.).
    */
    alsApp();
    adresse("/de/landing?browse=1");
    render(<AppEntryRedirect href="/de/fahrplan" />);

    expect(replace).not.toHaveBeenCalled();
  });

  test("Browser-Tab: die Landing Page bleibt stehen", () => {
    render(<AppEntryRedirect href="/de/fahrplan" />);

    expect(replace).not.toHaveBeenCalled();
  });
});
