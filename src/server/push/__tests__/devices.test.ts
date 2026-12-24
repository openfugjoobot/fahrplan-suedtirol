import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm, writeFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  credentialMatches,
  emptyDeviceStore,
  hashCredential,
  registerDevice,
  updateDevice,
  deleteDevice,
  FileDeviceStore,
  type DeviceRecord,
  type DeviceStore,
  type DeviceStoreData,
} from "../devices";

class MemoryDeviceStore implements DeviceStore {
  data: DeviceStoreData;
  writes = 0;

  constructor(data: DeviceStoreData = emptyDeviceStore()) {
    this.data = structuredClone(data);
  }

  async read() {
    return structuredClone(this.data);
  }

  async write(data: DeviceStoreData) {
    this.writes += 1;
    this.data = structuredClone(data);
  }
}

const installation = "6f1d3c1e-0a5e-4c39-9f5e-1f6f9a1b2c3d";

function input(token = "fcm-token-1") {
  return {
    installationId: installation,
    platform: "android" as const,
    pushToken: token,
    locale: "de" as const,
    appVersion: "1.0",
  };
}

describe("Geräte-Registrierung", () => {
  let store: MemoryDeviceStore;

  beforeEach(() => {
    store = new MemoryDeviceStore();
  });

  afterEach(() => {
    store = new MemoryDeviceStore();
  });

  it("gibt das Credential genau einmal heraus und speichert nur den Hash", async () => {
    const { device, credential } = await registerDevice(store, input(), 1000);

    expect(credential).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    const saved = store.data.devices[device.deviceId];
    expect(saved.credentialHash).toBe(hashCredential(credential));
    expect(JSON.stringify(store.data)).not.toContain(credential);
  });

  it("erkennt das richtige Credential und weist ein falsches ab", async () => {
    const { device, credential } = await registerDevice(store, input(), 1000);
    const saved: DeviceRecord = store.data.devices[device.deviceId];

    expect(credentialMatches(saved, credential)).toBe(true);
    expect(credentialMatches(saved, `${credential}x`)).toBe(false);
    expect(credentialMatches(saved, "")).toBe(false);
  });

  it("schreibt eine bestehende Installation fort statt sie zu verdoppeln", async () => {
    const first = await registerDevice(store, input("alt"), 1000);
    const second = await registerDevice(store, input("neu"), 2000);

    expect(second.device.deviceId).toBe(first.device.deviceId);
    expect(Object.keys(store.data.devices)).toHaveLength(1);
    expect(store.data.devices[first.device.deviceId].pushToken).toBe("neu");
    expect(store.data.devices[first.device.deviceId].createdAt).toBe(1000);
    expect(store.data.devices[first.device.deviceId].updatedAt).toBe(2000);
    // Neues Credential: das alte darf nach einer Neuinstallation nicht gelten.
    expect(credentialMatches(store.data.devices[first.device.deviceId], first.credential)).toBe(false);
    expect(credentialMatches(store.data.devices[first.device.deviceId], second.credential)).toBe(true);
  });

  it("aktualisiert Token und Sprache, ohne die Kennung zu verlieren", async () => {
    const { device } = await registerDevice(store, input(), 1000);

    const updated = await updateDevice(
      store,
      device.deviceId,
      { pushToken: "token-2", locale: "it" },
      3000,
    );

    expect(updated?.deviceId).toBe(device.deviceId);
    expect(updated?.pushToken).toBe("token-2");
    expect(updated?.locale).toBe("it");
    expect(updated?.appVersion).toBe("1.0");
    expect(updated?.updatedAt).toBe(3000);
  });

  it("meldet unbekannte Geräte als nicht gefunden", async () => {
    expect(await updateDevice(store, "gibt-es-nicht", { locale: "en" })).toBeNull();
    expect(await deleteDevice(store, "gibt-es-nicht")).toBe(false);
  });

  it("löscht eine Registrierung", async () => {
    const { device } = await registerDevice(store, input(), 1000);

    expect(await deleteDevice(store, device.deviceId)).toBe(true);
    expect(store.data.devices[device.deviceId]).toBeUndefined();
  });

  it("verwirft kaputte Einträge beim Lesen, statt daran zu scheitern", async () => {
    /*
      Der Normalfall fuer kaputte Daten ist ein alter oder halb geschriebener
      JSON-Stand auf der Platte (Dev, Docker) — genau den liest der
      FileDeviceStore ein.
    */
    const path = join(tmpdir(), `push-devices-${process.pid}-${Date.now()}.json`);
    await writeFile(
      path,
      JSON.stringify({
        devices: {
          ok: {
            deviceId: "ok",
            installationId: installation,
            platform: "android",
            pushToken: "token",
            locale: "de",
            appVersion: "1.0",
            credentialHash: "abc",
            createdAt: 1,
            updatedAt: 1,
            notified: {},
          },
          kaputt: { deviceId: "kaputt", pushToken: "" },
          falsch: { deviceId: "falsch", platform: "windows", pushToken: "x", credentialHash: "y" },
        },
      }),
      "utf8",
    );

    try {
      const data = await new FileDeviceStore(path).read();
      expect(Object.keys(data.devices)).toEqual(["ok"]);
      expect(data.devices.ok.pushToken).toBe("token");
    } finally {
      await rm(path, { force: true });
    }
  });
});
