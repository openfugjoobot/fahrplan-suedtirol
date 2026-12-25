import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { useState } from "react";
import { AppShell } from "../AppShell";
import type { SettingsSection, SettingsSheetNav } from "../SettingsSheet";
import { withI18n } from "@/i18n/testing";

vi.mock("@/lib/messagePush", () => ({
  currentMessagePushState: vi.fn(),
  enableMessagePush: vi.fn(),
  disableMessagePush: vi.fn(),
  messagePushLastError: vi.fn(() => ""),
}));

import {
  currentMessagePushState,
  disableMessagePush,
  enableMessagePush,
} from "@/lib/messagePush";

/** Wie in `AppShell.test`: offen/Unterseite liegen in der App, nicht in der Shell. */
function ShellHarness() {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<SettingsSection>(null);
  const settings: SettingsSheetNav = {
    open,
    section,
    setSection,
    toggle: () =>
      setOpen((offen) => {
        if (offen) setSection(null);
        return !offen;
      }),
    close: () => {
      setOpen(false);
      setSection(null);
    },
  };

  return (
    <AppShell
      companionOpen={false}
      onCompanionToggle={() => {}}
      messagesOpen={false}
      onMessagesToggle={() => {}}
      settings={settings}
      layer="standard"
      onLayerChange={() => {}}
      searchMode="mask"
      onSearchModeChange={() => {}}
      nearbyOnStart
      onNearbyOnStartChange={() => {}}
      map={<div />}
    >
      Panel
    </AppShell>
  );
}

function renderShell() {
  return render(withI18n(<ShellHarness />, "de"));
}

async function oeffnePushBereich() {
  await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
  await userEvent.click(screen.getByRole("button", { name: /Push-Meldungen/ }));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Push-Meldungen in den Einstellungen", () => {
  test("zeigt auf nicht unterstuetzten Geraeten einen Hinweis", async () => {
    vi.mocked(currentMessagePushState).mockResolvedValue("unsupported");
    renderShell();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    expect(screen.getByRole("button", { name: /Push-Meldungen/ })).toHaveTextContent(
      "Nicht verfügbar",
    );
    await userEvent.click(screen.getByRole("button", { name: /Push-Meldungen/ }));
    expect(
      screen.getByText("Push-Benachrichtigungen sind auf diesem Gerät nicht verfügbar."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "An" })).not.toBeInTheDocument();
  });

  test("schaltet Push an und wieder aus, ohne das Sheet zu schliessen", async () => {
    let zustand: "off" | "on" = "off";
    vi.mocked(currentMessagePushState).mockImplementation(async () => zustand);
    vi.mocked(enableMessagePush).mockImplementation(async () => {
      zustand = "on";
      return "on";
    });
    vi.mocked(disableMessagePush).mockImplementation(async () => {
      zustand = "off";
      return "off";
    });
    renderShell();
    await waitFor(() => expect(currentMessagePushState).toHaveBeenCalled());

    await oeffnePushBereich();
    await userEvent.click(screen.getByRole("button", { name: "An" }));
    await waitFor(() => expect(enableMessagePush).toHaveBeenCalledWith("de"));
    // Auswahl bleibt stehen — nur das X schliesst.
    expect(screen.getByRole("dialog", { name: "Einstellungen" })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "An" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Aus" }));
    await waitFor(() => expect(disableMessagePush).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Aus" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
  });

  test("zeigt die verweigerte Berechtigung als Hinweis", async () => {
    vi.mocked(currentMessagePushState).mockResolvedValue("denied");
    renderShell();
    await oeffnePushBereich();
    expect(
      screen.getByText("Benachrichtigungen sind im Browser blockiert. Bitte dort erlauben."),
    ).toBeInTheDocument();
  });
});
