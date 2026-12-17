import { afterEach, describe, expect, it, vi } from "vitest";
import {
  enableMessagePush,
  messagePushSupport,
  urlBase64ToUint8Array,
} from "../messagePush";

describe("messagePush", () => {
  it("wandelt URL-safe Base64 in Bytes um", () => {
    // "hello" in URL-safe Base64 ohne Padding
    expect(Array.from(urlBase64ToUint8Array("aGVsbG8"))).toEqual([104, 101, 108, 108, 111]);
    expect(Array.from(urlBase64ToUint8Array("-_8"))).toEqual([251, 255]);
  });

  it("meldet fehlende Browser-Unterstuetzung", () => {
    expect(messagePushSupport()).toBe("unsupported");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (window as unknown as Record<string, unknown>).PushManager;
  delete (window as unknown as Record<string, unknown>).Notification;
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
});

describe("enableMessagePush", () => {
  it("wartet auf den aktiven Worker und liest Schluessel notfalls ueber getKey", async () => {
    (window as unknown as Record<string, unknown>).PushManager = function PushManager() {};
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: {
        permission: "granted",
        requestPermission: vi.fn(async () => "granted"),
      },
    });
    const keyBytes = new Uint8Array([4, 1, 2, 3]);
    const p256dhBytes = new Uint8Array([104, 105]);
    const authBytes = new Uint8Array([97, 98]);
    const subscription = {
      endpoint: "https://push.example/a",
      options: { applicationServerKey: null },
      toJSON: () => ({ endpoint: "https://push.example/a" }),
      getKey: (name: string) => (name === "p256dh" ? p256dhBytes.buffer : authBytes.buffer),
    };
    const registration = {
      pushManager: {
        getSubscription: vi.fn(async () => null),
        subscribe: vi.fn(async () => subscription),
      },
    };
    const registrationSpy = vi.fn(async () => registration);
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        ready: Promise.resolve(registration),
        getRegistration: registrationSpy,
      },
    });
    const publicKey = btoa(String.fromCharCode(...keyBytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ publicKey }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(enableMessagePush("de")).resolves.toBe("on");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const body = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body));
    expect(body).toEqual({
      subscription: {
        endpoint: "https://push.example/a",
        keys: { p256dh: "aGk", auth: "YWI" },
      },
      locale: "de",
    });
  });
});
