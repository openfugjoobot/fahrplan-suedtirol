import { afterEach, describe, expect, it, vi } from "vitest";

const { requestMessagePushOnStart } = vi.hoisted(() => ({
  requestMessagePushOnStart: vi.fn(async () => "off"),
}));

vi.mock("@/lib/messagePush", () => ({
  requestMessagePushOnStart,
}));

import { requestCompanionPermissions } from "../companionPermissions";

function stubNavigator(overrides: {
  geolocation?: { getCurrentPosition: ReturnType<typeof vi.fn> };
  permissions?: unknown;
}) {
  vi.stubGlobal("navigator", overrides as unknown as Navigator);
}

afterEach(() => {
  vi.unstubAllGlobals();
  requestMessagePushOnStart.mockClear();
});

describe("requestCompanionPermissions", () => {
  it("fragt Push an und holt den Standort nur, wenn die Freigabe offen ist", () => {
    const getCurrentPosition = vi.fn();
    stubNavigator({
      geolocation: { getCurrentPosition },
      permissions: { query: vi.fn(async () => ({ state: "prompt" })) },
    });

    requestCompanionPermissions("de");

    expect(requestMessagePushOnStart).toHaveBeenCalledWith("de");
    return Promise.resolve().then(() => {
      expect(getCurrentPosition).toHaveBeenCalledOnce();
    });
  });

  it("fragt den Standort nicht erneut, wenn er schon erlaubt ist", async () => {
    const getCurrentPosition = vi.fn();
    stubNavigator({
      geolocation: { getCurrentPosition },
      permissions: { query: vi.fn(async () => ({ state: "granted" })) },
    });

    requestCompanionPermissions("it");
    await Promise.resolve();

    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it("fragt ohne Permissions-API direkt nach dem Standort", () => {
    const getCurrentPosition = vi.fn();
    stubNavigator({ geolocation: { getCurrentPosition } });

    requestCompanionPermissions("en");

    expect(getCurrentPosition).toHaveBeenCalledOnce();
  });

  it("fragt auch dann nach dem Standort, wenn permissions.query scheitert", async () => {
    const getCurrentPosition = vi.fn();
    stubNavigator({
      geolocation: { getCurrentPosition },
      permissions: { query: vi.fn(async () => Promise.reject(new Error("unsupported"))) },
    });

    requestCompanionPermissions("de");
    await vi.waitFor(() => expect(getCurrentPosition).toHaveBeenCalledOnce());
  });
});
