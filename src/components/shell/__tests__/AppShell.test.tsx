import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { AppShell } from "../AppShell";
import { withI18n } from "@/i18n/testing";

describe("AppShell", () => {
  test("Marke und Meldungen-Eintrag sind sichtbar, die Karte liegt dahinter", () => {
    render(
      withI18n(
        <AppShell
          messagesOpen={false}
          onMessagesToggle={() => {}}
          layer="standard"
          onLayerChange={() => {}}
          map={<div data-testid="map" />}
          bearing={0}
          onBearingReset={() => {}}
        >
          Panel
        </AppShell>,
      ),
    );

    expect(screen.getByTestId("brand")).toHaveTextContent("fahrplan·südtirol");
    // Kein Burgermenü mehr: der einzige Eintrag steht direkt in der Kopfzeile.
    expect(screen.queryByRole("button", { name: "Menü" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Meldungen" })).toBeInTheDocument();
    expect(screen.getByTestId("map")).toBeInTheDocument();
  });

  test("der Titel fuehrt auf die Auskunft, nicht zur Landing Page", () => {
    /*
      In der App soll der Titel immer nur zum Fahrplan fuehren. Vorher zeigte er
      auf `/<locale>/landing` — der Tipp verliess damit die App (Wunsch 13.12.).
    */
    render(
      withI18n(
        <AppShell
          messagesOpen={false}
          onMessagesToggle={() => {}}
          layer="standard"
          onLayerChange={() => {}}
          map={<div />}
          bearing={0}
          onBearingReset={() => {}}
        >
          Panel
        </AppShell>,
      ),
    );

    expect(screen.getByTestId("brand")).toHaveAttribute("href", "/de/fahrplan");
  });

  test("der Eintrag meldet, ob die Meldungen offen sind", async () => {
    const onMessagesToggle = vi.fn();
    render(
      withI18n(
        <AppShell
          messagesOpen
          onMessagesToggle={onMessagesToggle}
          layer="satellite"
          onLayerChange={() => {}}
          map={<div />}
          bearing={0}
          onBearingReset={() => {}}
        >
          Panel
        </AppShell>,
      ),
    );

    const button = screen.getByRole("button", { name: "Meldungen" });
    expect(button).toHaveAttribute("aria-expanded", "true");

    await userEvent.click(button);
    expect(onMessagesToggle).toHaveBeenCalledOnce();
  });

  test("Fahrzeuge schaltbar, Zustand im Speicher", async () => {
    window.localStorage.clear();
    render(
      withI18n(
        <AppShell
          messagesOpen={false}
          onMessagesToggle={() => {}}
          layer="standard"
          onLayerChange={() => {}}
          map={<div />}
          bearing={0}
          onBearingReset={() => {}}
        >
          Panel
        </AppShell>,
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    const zeile = screen.getByRole("menuitemcheckbox", { name: /Fahrzeuge/ });
    // Standard: aus.
    expect(zeile).toHaveAttribute("aria-checked", "false");

    await userEvent.click(zeile);
    // Menue bleibt offen, damit man die Karte sofort sieht.
    expect(screen.getByRole("menuitemcheckbox", { name: /Fahrzeuge/ })).toHaveAttribute("aria-checked", "true");
    expect(window.localStorage.getItem("sta-mbk:vehicles")).toBe("1");
  });

  test("der Einstellungen-Knopf schliesst das Menue beim zweiten Tipp", async () => {
    /*
      Gemeldet 08.12.: Der Pointerdown daneben schloss das Menue, der Klick
      desselben Tipps oeffnete es sofort wieder — der Knopf liess sich nicht
      zuklappen.
    */
    render(
      withI18n(
        <AppShell
          messagesOpen={false}
          onMessagesToggle={() => {}}
          layer="standard"
          onLayerChange={() => {}}
          map={<div />}
          bearing={0}
          onBearingReset={() => {}}
        >
          Panel
        </AppShell>,
      ),
    );

    const knopf = screen.getByRole("button", { name: "Einstellungen" });
    await userEvent.click(knopf);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await userEvent.click(knopf);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    // Und ein dritter Tipp oeffnet wieder.
    await userEvent.click(knopf);
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  test("auch aus einer Unterebene schliesst der Knopf ganz", async () => {
    render(
      withI18n(
        <AppShell
          messagesOpen={false}
          onMessagesToggle={() => {}}
          layer="standard"
          onLayerChange={() => {}}
          map={<div />}
          bearing={0}
          onBearingReset={() => {}}
        >
          Panel
        </AppShell>,
      ),
    );

    const knopf = screen.getByRole("button", { name: "Einstellungen" });
    await userEvent.click(knopf);
    await userEvent.click(screen.getByRole("menuitem", { name: /Sprache/ }));
    expect(screen.getByRole("menuitem", { name: "Deutsch" })).toBeInTheDocument();

    await userEvent.click(knopf);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  test("Sprachmenue fuehrt auf die Auskunft der jeweiligen Sprache", async () => {
    /*
      Vorher gab es in der App ueberhaupt keinen Sprachumschalter — wer auf
      /it/orari landete, musste zurueck auf die Landing Page (gemessen 07.12.).
    */
    const { container } = render(
      withI18n(
        <AppShell
          messagesOpen={false}
          onMessagesToggle={() => {}}
          layer="standard"
          onLayerChange={() => {}}
          map={<div />}
          bearing={0}
          onBearingReset={() => {}}
        >
          Panel
        </AppShell>,
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Sprache/ }));

    const links = [...container.querySelectorAll('a[hrefLang]')].map((a) => ({
      lang: a.getAttribute("hrefLang"),
      href: a.getAttribute("href"),
    }));
    expect(links).toEqual([
      { lang: "de", href: "/de/fahrplan" },
      { lang: "it", href: "/it/orari" },
      { lang: "en", href: "/en/timetable" },
    ]);
  });

  test("Schriftgroesse waehlbar und gespeichert", async () => {
    window.localStorage.clear();
    delete document.documentElement.dataset.textSize;
    render(
      withI18n(
        <AppShell
          messagesOpen={false}
          onMessagesToggle={() => {}}
          layer="standard"
          onLayerChange={() => {}}
          map={<div />}
          bearing={0}
          onBearingReset={() => {}}
        >
          Panel
        </AppShell>,
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Schriftgröße/ }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: /Groß/ }));

    expect(window.localStorage.getItem("sta-mbk:text-size")).toBe("large");
    expect(document.documentElement.dataset.textSize).toBe("large");
  });

  test("Schriftgroesse bleibt nach erneutem Oeffnen markiert", async () => {
    window.localStorage.clear();
    delete document.documentElement.dataset.textSize;
    render(
      withI18n(
        <AppShell
          messagesOpen={false}
          onMessagesToggle={() => {}}
          layer="standard"
          onLayerChange={() => {}}
          map={<div />}
          bearing={0}
          onBearingReset={() => {}}
        >
          Panel
        </AppShell>,
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Schriftgröße/ }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: /Groß/ }));

    // Erneut oeffnen: die Uebersicht zeigt den neuen Wert, das Radio ist gesetzt.
    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    expect(screen.getByRole("menuitem", { name: /Schriftgröße/ })).toHaveTextContent("Groß");
    await userEvent.click(screen.getByRole("menuitem", { name: /Schriftgröße/ }));
    expect(screen.getByRole("menuitemradio", { name: /Groß/ })).toHaveAttribute("aria-checked", "true");
  });

  test("Schriftgroesse faellt bei gesperrtem Speicher nicht aus", async () => {
    /*
      Privater Modus: localStorage wirft (SecurityError). Die Einstellung darf
      dann nicht abstuerzen und muss in dieser Sitzung trotzdem wirken
      (Review 14.12.).
    */
    vi.spyOn(Storage.prototype, "getItem").mockImplementation((key: string) => {
      if (key === "sta-mbk:text-size") throw new Error("blocked");
      return null;
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    try {
      delete document.documentElement.dataset.textSize;
      render(
        withI18n(
          <AppShell
            messagesOpen={false}
            onMessagesToggle={() => {}}
            layer="standard"
            onLayerChange={() => {}}
            map={<div />}
            bearing={0}
            onBearingReset={() => {}}
          >
            Panel
          </AppShell>,
        ),
      );
      expect(document.documentElement.dataset.textSize).toBe("normal");

      await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
      await userEvent.click(screen.getByRole("menuitem", { name: /Schriftgröße/ }));
      await userEvent.click(screen.getByRole("menuitemradio", { name: /Groß/ }));
      expect(document.documentElement.dataset.textSize).toBe("large");
    } finally {
      vi.restoreAllMocks();
    }
  });

  test("Fahrzeuge-Zeile spricht Englisch", async () => {
    window.localStorage.clear();
    render(
      withI18n(
        <AppShell
          messagesOpen={false}
          onMessagesToggle={() => {}}
          layer="standard"
          onLayerChange={() => {}}
          map={<div />}
          bearing={0}
          onBearingReset={() => {}}
        >
          Panel
        </AppShell>,
        "en",
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    const zeile = screen.getByRole("menuitemcheckbox", { name: /Vehicles/ });
    /*
      Den Zustand zeigt nur das Kaestchen (`aria-checked`). Ein „An"/„Aus"
      daneben war doppelt (Wunsch 12.11.) — deshalb steht „On"/„Off" nicht
      mehr im Text.
    */
    expect(zeile).toHaveAttribute("aria-checked", "false");
    expect(zeile).not.toHaveTextContent(/On|Off/);
    await userEvent.click(zeile);
    expect(screen.getByRole("menuitemcheckbox", { name: /Vehicles/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });
});
