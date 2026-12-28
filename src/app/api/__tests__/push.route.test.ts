import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/server/push/subscriptions", () => ({
  getVapidPublicKey: vi.fn(() => "public-key"),
  savePushSubscription: vi.fn(async () => {}),
  removePushSubscription: vi.fn(async () => {}),
}));

vi.mock("@/server/push/dispatchUseCase", () => ({
  runPushDispatch: vi.fn(async () => ({ seeded: false, sent: 2, removed: 1, failed: 0 })),
  runPushTest: vi.fn(async () => ({ sent: 2, failed: 0, removed: 0 })),
}));

import { DELETE as deletePush, GET, POST } from "@/app/api/push/route";
import { POST as dispatch } from "@/app/api/push/dispatch/route";
import { savePushSubscription, removePushSubscription } from "@/server/push/subscriptions";
import { runPushDispatch, runPushTest } from "@/server/push/dispatchUseCase";

function request(url: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  return new NextRequest(new URL(url, "http://localhost"), init);
}

const subscription = {
  endpoint: "https://push.example/a",
  keys: { p256dh: "p", auth: "a" },
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("/api/push", () => {
  it("liefert den oeffentlichen VAPID-Schluessel ohne Cache", async () => {
    const response = await GET(request("/api/push"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ publicKey: "public-key" });
  });

  it("speichert eine Subscription samt Sprache", async () => {
    const response = await POST(
      request("/api/push", {
        method: "POST",
        body: JSON.stringify({ subscription, locale: "it" }),
      }),
    );
    expect(response.status).toBe(200);
    expect(savePushSubscription).toHaveBeenCalledWith({
      endpoint: subscription.endpoint,
      keys: subscription.keys,
      locale: "it",
    });
  });

  it("lehnt eine ungueltige Subscription ab", async () => {
    const response = await POST(
      request("/api/push", {
        method: "POST",
        body: JSON.stringify({ subscription: { endpoint: "kein-url" }, locale: "de" }),
      }),
    );
    expect(response.status).toBe(400);
    expect(savePushSubscription).not.toHaveBeenCalled();
  });

  /*
    Der Endpunkt wird beim Cron-Lauf vom Server aufgerufen (`web-push`).
    Ohne Pruefung war das eine offene Tuere ins eigene Netz: ein Abo auf
    `http://169.254.169.254/...` oder `http://10.0.0.5:6379/` wurde
    gespeichert und abgefeuert.
  */
  it("lehnt Endpunkte im eigenen Netz ab", async () => {
    const verboten = [
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.5:6379/",
      "https://127.0.0.1/push",
      "https://localhost/push",
      "http://push.example/a",
    ];

    for (const endpoint of verboten) {
      const response = await POST(
        request("/api/push", {
          method: "POST",
          body: JSON.stringify({
            subscription: { endpoint, keys: { p256dh: "p", auth: "a" } },
            locale: "de",
          }),
        }),
      );
      expect(response.status, endpoint).toBe(400);
    }
    expect(savePushSubscription).not.toHaveBeenCalled();
  });

  it("lehnt auch beim Abmelden einen Endpunkt im eigenen Netz ab", async () => {
    const response = await deletePush(
      request("/api/push", {
        method: "DELETE",
        body: JSON.stringify({ endpoint: "https://10.0.0.5/push" }),
      }),
    );
    expect(response.status).toBe(400);
    expect(removePushSubscription).not.toHaveBeenCalled();
  });

  it("entfernt eine Subscription", async () => {
    const response = await deletePush(
      request("/api/push", {
        method: "DELETE",
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      }),
    );
    expect(response.status).toBe(200);
    expect(removePushSubscription).toHaveBeenCalledWith(subscription.endpoint);
  });

  it("lehnt DELETE ohne Endpunkt ab", async () => {
    const response = await deletePush(
      request("/api/push", { method: "DELETE", body: JSON.stringify({}) }),
    );
    expect(response.status).toBe(400);
    expect(removePushSubscription).not.toHaveBeenCalled();
  });
});

describe("POST /api/push/dispatch", () => {
  it("verlangt das Cron-Secret", async () => {
    vi.stubEnv("CRON_SECRET", "geheim");
    const response = await dispatch(
      request("/api/push/dispatch", { method: "POST", headers: { authorization: "Bearer falsch" } }),
    );
    expect(response.status).toBe(401);
    expect(runPushDispatch).not.toHaveBeenCalled();
  });

  it("antwortet 503, wenn kein Secret konfiguriert ist", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const response = await dispatch(request("/api/push/dispatch", { method: "POST" }));
    expect(response.status).toBe(503);
    expect(runPushDispatch).not.toHaveBeenCalled();
  });

  it("fuehrt den Versand mit gueltigem Secret aus", async () => {
    vi.stubEnv("CRON_SECRET", "geheim");
    const response = await dispatch(
      request("/api/push/dispatch", {
        method: "POST",
        headers: { authorization: "Bearer geheim" },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(runPushDispatch).toHaveBeenCalledOnce();
    expect(await response.json()).toEqual({ seeded: false, sent: 2, removed: 1, failed: 0 });
  });

  it("nimmt das Schema auch klein geschrieben", async () => {
    // RFC 6750: das Schema ist case-insensitiv. Vorher scheiterte `bearer`
    // hier, waehrend die Geraete-Route es annahm.
    vi.stubEnv("CRON_SECRET", "geheim");
    const response = await dispatch(
      request("/api/push/dispatch", {
        method: "POST",
        headers: { authorization: "bearer geheim" },
      }),
    );
    expect(response.status).toBe(200);
  });

  it("verschickt mit ?test=1 eine Testnachricht", async () => {
    vi.stubEnv("CRON_SECRET", "geheim");
    const response = await dispatch(
      request("/api/push/dispatch?test=1", {
        method: "POST",
        headers: { authorization: "Bearer geheim" },
      }),
    );
    expect(response.status).toBe(200);
    expect(runPushTest).toHaveBeenCalledOnce();
    expect(runPushDispatch).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({ sent: 2, failed: 0, removed: 0 });
  });
});
