import { createVerify, generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAssertion, sendFcm, serviceAccountFromEnv, type ServiceAccount } from "../fcm";
import type { DeviceRecord } from "../devices";

/*
  FCM ohne Google: Der Service Account wird hier erzeugt, `fetch` ist eine
  Attrappe. Geprueft wird, was der Server wirklich tut — RS256 signieren,
  Token holen, data-only schicken, tote Tokens als „gone“ melden.
*/

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

const account: ServiceAccount = {
  client_email: "push@example.iam.gserviceaccount.com",
  private_key: privateKey,
  project_id: "fahrplan-test",
};

function device(overrides: Partial<DeviceRecord> = {}): DeviceRecord {
  return {
    deviceId: "d1",
    installationId: "i1",
    platform: "android",
    pushToken: "fcm-token",
    locale: "de",
    appVersion: "1.0",
    credentialHash: "hash",
    createdAt: 1,
    updatedAt: 1,
    notified: {},
    ...overrides,
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("FCM", () => {
  it("signiert die Assertion mit dem privaten Schlüssel (RS256)", () => {
    const assertion = buildAssertion(account, 1_700_000_000);
    const [header, claims, signature] = assertion.split(".");

    expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({
      alg: "RS256",
      typ: "JWT",
    });
    const payload = JSON.parse(Buffer.from(claims, "base64url").toString()) as {
      iss: string;
      scope: string;
      exp: number;
    };
    expect(payload.iss).toBe(account.client_email);
    expect(payload.scope).toContain("firebase.messaging");
    expect(payload.exp).toBe(1_700_000_000 + 3600);

    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${header}.${claims}`);
    expect(verifier.verify(publicKey, Buffer.from(signature, "base64url"))).toBe(true);
  });

  it("holt ein Token und schickt eine data-only-Nachricht", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const doFetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).includes("oauth2")) return json({ access_token: "ya29.test", expires_in: 3600 });
      return json({ name: "projects/fahrplan-test/messages/1" });
    });

    const outcome = await sendFcm(
      device(),
      { title: "Sperre", body: "Linie 120 fällt aus", url: "/de?messages=1", tag: "m-1" },
      { fetch: doFetch as unknown as typeof fetch, account, now: () => 1_700_000_000_000 },
    );

    expect(outcome).toBe("ok");
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toBe(
      "https://fcm.googleapis.com/v1/projects/fahrplan-test/messages:send",
    );
    const body = JSON.parse(String(calls[1].init?.body)) as {
      message: { token: string; data: Record<string, string>; android: { priority: string } };
    };
    expect(body.message.token).toBe("fcm-token");
    expect(body.message.data.tag).toBe("m-1");
    expect(body.message.android.priority).toBe("high");
  });

  it("meldet ein totes Token als „gone“, damit die Registrierung verschwindet", async () => {
    const doFetch = vi.fn(async (url: string | URL) => {
      if (String(url).includes("oauth2")) return json({ access_token: "ya29.test", expires_in: 3600 });
      return json(
        {
          error: {
            status: "NOT_FOUND",
            message: "Requested entity was not found.",
            details: [{ errorCode: "UNREGISTERED" }],
          },
        },
        404,
      );
    });

    expect(
      await sendFcm(device(), { title: "t", body: "b", url: "u", tag: "x" }, {
        fetch: doFetch as unknown as typeof fetch,
        account,
        now: () => 1_700_000_000_000,
      }),
    ).toBe("gone");
  });

  it("blockiert andere Geräte nicht, wenn FCM einen Fehler meldet", async () => {
    const doFetch = vi.fn(async (url: string | URL) => {
      if (String(url).includes("oauth2")) return json({ access_token: "ya29.test", expires_in: 3600 });
      return json({ error: { status: "INTERNAL" } }, 500);
    });

    expect(
      await sendFcm(device(), { title: "t", body: "b", url: "u", tag: "x" }, {
        fetch: doFetch as unknown as typeof fetch,
        account,
        now: () => 1_700_000_000_000,
      }),
    ).toBe("error");
  });

  it("ist ohne Service Account nicht eingerichtet und schickt nichts", async () => {
    const doFetch = vi.fn();

    expect(
      await sendFcm(device(), { title: "t", body: "b", url: "u", tag: "x" }, {
        fetch: doFetch as unknown as typeof fetch,
        account: null,
      }),
    ).toBe("error");
    expect(doFetch).not.toHaveBeenCalled();
  });

  it("liest den Service Account aus der Umgebung", () => {
    expect(serviceAccountFromEnv({})).toBeNull();
    expect(serviceAccountFromEnv({ FCM_SERVICE_ACCOUNT: "kein json" })).toBeNull();
    expect(
      serviceAccountFromEnv({
        FCM_SERVICE_ACCOUNT: JSON.stringify({
          client_email: "a@b",
          private_key: "-----BEGIN-----\\nkey\\n-----END-----",
          project_id: "p",
        }),
      }),
    ).toMatchObject({
      client_email: "a@b",
      project_id: "p",
      private_key: "-----BEGIN-----\nkey\n-----END-----",
    });
  });
});
