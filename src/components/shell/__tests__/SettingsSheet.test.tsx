import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { useState } from "react";
import {
  SettingsSheet,
  type SettingsSection,
  type SettingsSheetState,
} from "../SettingsSheet";
import { withI18n } from "@/i18n/testing";

/**
 * Die Werte kommen in der App aus `AppShell`, offen/Unterseite aus
 * `TimetableApp`. Hier haelt der Harness die Unterseite, damit „Karte" →
 * Wahl → „Zurueck" wie im Betrieb laeuft.
 */
function makeState(
  over: Partial<SettingsSheetState> = {},
): SettingsSheetState {
  return {
    open: true,
    section: null,
    setSection: vi.fn(),
    toggle: vi.fn(),
    close: vi.fn(),
    layer: "standard",
    onLayerChange: vi.fn(),
    theme: "system",
    onThemeChange: vi.fn(),
    searchMode: "mask",
    onSearchModeChange: vi.fn(),
    nearbyOnStart: true,
    onNearbyOnStartChange: vi.fn(),
    pushState: "off",
    pushError: "",
    onPushToggle: vi.fn(async () => true),
    textSize: "normal",
    onTextSizeChange: vi.fn(),
    vehicles: false,
    onVehiclesChange: vi.fn(),
    locale: "de",
    journeyCount: 0,
    onOpenJourneyBook: vi.fn(),
    ...over,
  };
}

function Harness({
  over = {},
  start = null,
}: {
  over?: Partial<SettingsSheetState>;
  start?: SettingsSection;
}) {
  const [section, setSection] = useState<SettingsSection>(start);
  const [layer, setLayer] = useState(over.layer ?? "standard");
  const state = makeState({
    ...over,
    section,
    setSection,
    layer,
    onLayerChange: (next) => {
      setLayer(next);
      over.onLayerChange?.(next);
    },
  });
  return <SettingsSheet state={state} />;
}

function renderSheet(options: Parameters<typeof Harness>[0] = {}) {
  return render(withI18n(<Harness {...options} />));
}

describe("SettingsSheet", () => {
  test("oeffnet als Dialog mit der Uebersicht", () => {
    renderSheet();
    const dialog = screen.getByRole("dialog", { name: "Einstellungen" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Karte/ })).toHaveTextContent("Standard");
    expect(screen.getByRole("button", { name: /Fahrzeuge/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sprache/ })).toBeInTheDocument();
  });

  test("Unterseite oeffnen und ueber „Zurueck“ verlassen", async () => {
    renderSheet();

    await userEvent.click(screen.getByRole("button", { name: /Karte/ }));
    expect(screen.getByRole("button", { name: "Satellit" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sprache/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Zurück" }));
    expect(screen.getByRole("button", { name: /Sprache/ })).toBeInTheDocument();
  });

  test("Auswahl setzt den Wert, das Sheet bleibt offen", async () => {
    const onLayerChange = vi.fn();
    renderSheet({ over: { onLayerChange } });

    await userEvent.click(screen.getByRole("button", { name: /Karte/ }));
    await userEvent.click(screen.getByRole("button", { name: "Satellit" }));

    expect(onLayerChange).toHaveBeenCalledWith("satellite");
    // Kein Schliessen nach der Wahl: nur das X schliesst.
    expect(screen.getByRole("dialog", { name: "Einstellungen" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Satellit" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("nur X schliesst das Sheet", async () => {
    const close = vi.fn();
    renderSheet({ over: { close } });

    await userEvent.click(
      screen.getByRole("button", { name: "Einstellungen schließen" }),
    );
    expect(close).toHaveBeenCalledOnce();
  });

  test("Escape geht erst eine Stufe zurueck, dann zu", async () => {
    const close = vi.fn();
    renderSheet({ over: { close }, start: "map" });

    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /Sprache/ })).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();

    await userEvent.keyboard("{Escape}");
    expect(close).toHaveBeenCalledOnce();
  });

  test("Sprachliste verlinkt die Auskunft je Sprache", async () => {
    const { container } = renderSheet();
    await userEvent.click(screen.getByRole("button", { name: /Sprache/ }));

    const links = [...container.querySelectorAll("a[hrefLang]")].map((a) => ({
      lang: a.getAttribute("hrefLang"),
      href: a.getAttribute("href"),
    }));
    expect(links).toEqual([
      { lang: "de", href: "/de/fahrplan" },
      { lang: "it", href: "/it/orari" },
      { lang: "en", href: "/en/timetable" },
    ]);
  });

  test("„Ueber diese App“ verlaesst die App in einem neuen Tab", () => {
    renderSheet();
    const link = screen.getByRole("link", {
      name: "Über diese App (öffnet in neuem Tab)",
    });
    expect(link).toHaveAttribute("href", "/de/landing?browse=1");
    expect(link).toHaveAttribute("target", "_blank");
  });

  test("Fahrtenbuch-Zeile oeffnet das naechste Blatt", async () => {
    const onOpenJourneyBook = vi.fn();
    renderSheet({ over: { onOpenJourneyBook } });

    const eintrag = screen.getByRole("button", { name: /Fahrtenbuch/ });
    expect(eintrag).toHaveAttribute("aria-haspopup", "dialog");
    await userEvent.click(eintrag);
    expect(onOpenJourneyBook).toHaveBeenCalledOnce();
  });
});
