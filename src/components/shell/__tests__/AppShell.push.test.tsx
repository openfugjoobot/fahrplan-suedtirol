import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { AppShell } from "../AppShell";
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

function renderShell() {
  return render(
    withI18n(
      <AppShell
      companionOpen={false}
      onCompanionToggle={() => {}}
        messagesOpen={false}
        onMessagesToggle={() => {}}
        layer="standard"
        onLayerChange={() => {}}
        searchMode="mask"
        onSearchModeChange={() => {}}
        nearbyOnStart
        onNearbyOnStartChange={() => {}}
        map={<div />}
        bearing={0}
        mapViewMode="north"
        onMapViewModeToggle={() => {}}
        onZoomIn={() => {}}
        onZoomOut={() => {}}
        onLocate={() => {}}
      >
        Panel
      </AppShell>,
      "de",
    ),
  );
}

async function oeffnePushBereich() {
  await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
  await userEvent.click(screen.getByRole("menuitem", { name: /Push-Meldungen/ }));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Push-Meldungen in den Einstellungen", () => {
  test("zeigt auf nicht unterstuetzten Geraeten einen Hinweis", async () => {
    vi.mocked(currentMessagePushState).mockResolvedValue("unsupported");
    renderShell();

    await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    expect(screen.getByRole("menuitem", { name: /Push-Meldungen/ })).toHaveTextContent(
      "Nicht verfügbar",
    );
    await userEvent.click(screen.getByRole("menuitem", { name: /Push-Meldungen/ }));
    expect(
      screen.getByText("Push-Benachrichtigungen sind auf diesem Gerät nicht verfügbar."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("menuitemradio", { name: "An" })).not.toBeInTheDocument();
  });

  test("schaltet Push an und wieder aus", async () => {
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
    await userEvent.click(screen.getByRole("menuitemradio", { name: "An" }));
    await waitFor(() => expect(enableMessagePush).toHaveBeenCalledWith("de"));
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

    await oeffnePushBereich();
    expect(screen.getByRole("menuitemradio", { name: "An" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Aus" }));
    await waitFor(() => expect(disableMessagePush).toHaveBeenCalledOnce());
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
