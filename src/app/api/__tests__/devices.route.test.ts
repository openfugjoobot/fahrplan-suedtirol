import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { resetRateLimits } from "@/server/push/rateLimit";

/*
  `POST /api/devices`, `PATCH`/`DELETE /api/devices/{deviceId}`.

  Der Store ist auf der Platte (kein Redis im Test) und liegt in einem
  temporaeren Verzeichnis; jede Pruefung raeumt ihn weg.
*/

const storeDir = vi.hoisted(() => {
  // Wird vor dem Import der Route ausgewertet.
  return { path: "" };
});

vi.mock("@/server/push/devices", async () => {
  const actual = await vi.importActual<typeof import("@/server/push/devices")>(
    "@/server/push/devices",
  );
  const os = await import("node:os");
  const path = await import("node:path");
  const fs = await import("node:fs/promises");
  storeDir.path = await fs.mkdtemp(path.join(os.tmpdir(), "devices-route-"));
  return {
    ...actual,
    createDeviceStore: () => new actual.FileDeviceStore(path.join(storeDir.path, "devices.json")),
  };
});

import { POST } from "@/app/api/devices/route";
import { DELETE, PATCH } from "@/app/api/devices/[deviceId]/route";

const installation = "6f1d3c1e-0a5e-4c39-9f5e-1f6f9a1b2c3d";

function post(body: unknown) {
  return POST(
    new NextRequest(new URL("http://localhost/api/devices"), {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }),
  );
}

function patch(deviceId: string, body: unknown, credential?: string) {
  return PATCH(
    new NextRequest(new URL(`http://localhost/api/devices/${deviceId}`), {
      method: "PATCH",
      body: JSON.stringify(body),
      headers: {
        "content-type": "application/json",
        ...(credential ? { authorization: `Bearer ${credential}` } : {}),
      },
    }),
    { params: Promise.resolve({ deviceId }) },
  );
}

function remove(deviceId: string, credential?: string) {
  return DELETE(
    new NextRequest(new URL(`http://localhost/api/devices/${deviceId}`), {
      method: "DELETE",
      headers: credential ? { authorization: `Bearer ${credential}` } : {},
    }),
    { params: Promise.resolve({ deviceId }) },
  );
}

const register = {
  installationId: installation,
  platform: "android",
  pushToken: "fcm-token-1",
  locale: "de",
  appVersion: "1.0",
};

async function registered() {
  const response = await post(register);
  return (await response.json()) as { deviceId: string; credential: string };
}

describe("/api/devices", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("legt eine Registrierung an und gibt das Credential einmal zurück", async () => {
    const response = await post(register);
    const body = (await response.json()) as { deviceId: string; credential: string };

    expect(response.status).toBe(201);
    expect(body.deviceId).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.credential.length).toBeGreaterThan(30);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("weist unbrauchbare Registrierungen ab", async () => {
    expect((await post({ ...register, installationId: "keine-uuid" })).status).toBe(400);
    expect((await post({ ...register, platform: "windows" })).status).toBe(400);
    expect((await post({ ...register, pushToken: "" })).status).toBe(400);
  });

  it("nimmt Token, Sprache und Version per PATCH mit Credential an", async () => {
    const { deviceId, credential } = await registered();

    const response = await patch(deviceId, { pushToken: "fcm-token-2", locale: "it" }, credential);

    expect(response.status).toBe(200);
    expect((await response.json()) as object).toMatchObject({ ok: true });
  });

  it("weist ein fremdes oder fehlendes Credential ab", async () => {
    const { deviceId } = await registered();

    expect((await patch(deviceId, { pushToken: "x" })).status).toBe(401);
    expect((await patch(deviceId, { pushToken: "x" }, "falsch")).status).toBe(401);
    expect((await remove(deviceId)).status).toBe(401);
    expect((await remove(deviceId, "falsch")).status).toBe(401);
  });

  it("meldet unbekannte Geräte als 404", async () => {
    const fehlt = "00000000-0000-4000-8000-000000000000";
    expect((await patch(fehlt, { locale: "en" }, "egal")).status).toBe(404);
    expect((await remove(fehlt, "egal")).status).toBe(404);
  });

  it("löscht die Registrierung und macht das Credential danach wertlos", async () => {
    const { deviceId, credential } = await registered();

    expect((await remove(deviceId, credential)).status).toBe(204);
    expect((await patch(deviceId, { pushToken: "x" }, credential)).status).toBe(404);
  });

  it("bremst eine Registrierungs-Schleife aus", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 7; i += 1) {
      statuses.push((await post(register)).status);
    }

    expect(statuses.slice(0, 5).every((status) => status === 201)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });

  /*
    Die Grenze je `installationId` sieht kein Fluten mit immer neuen IDs —
    jede ID bringt ihr eigenes Budget mit. Der globale Zaehler deckelt es,
    ohne IP und ohne User-Agent zu speichern.
  */
  it("bremst viele Registrierungen mit wechselnden IDs", async () => {
    let letzte = 0;
    let abgewiesen = 0;
    for (let i = 0; i < 125; i += 1) {
      const id = `6f1d3c1e-0a5e-4c39-9f5e-${String(i).padStart(12, "0")}`;
      letzte = (await post({ ...register, installationId: id })).status;
      if (letzte === 429) {
        abgewiesen += 1;
        break;
      }
    }

    expect(letzte).toBe(429);
    expect(abgewiesen).toBe(1);
  });
});
