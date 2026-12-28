import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Locale } from "@/i18n/config";
import {
  createRedis,
  parseRedisJson,
  redisConfigured,
  type RedisLike,
} from "@/server/storage/redis";

/*
  Geraete-Registrierung fuer native Push-Nachrichten (FCM, spaeter APNs).

  Getrennt von den Browser-Abos: Ein Geraet hat ein Credential, ein Abo hat
  einen Endpunkt. Beides landet im selben Redis, aber unter eigenen Schluesseln
  — ein Fehler hier darf den Web-Push nicht mitreissen (ADR 0003).

  Das Credential verlaesst den Server genau einmal, bei der Registrierung.
  Gespeichert wird nur sein SHA-256: Wer den Store liest, kann sich damit
  nicht als Geraet ausgeben.
*/

const REDIS_KEY = "fahrplan:push:devices";

export type DevicePlatform = "android" | "ios";

export interface DeviceRecord {
  deviceId: string;
  /** Vom Client erzeugte UUID; ueberlebt Neuinstallationen nicht. */
  installationId: string;
  platform: DevicePlatform;
  pushToken: string;
  locale: Locale;
  appVersion: string;
  /** SHA-256 (hex) des Credentials. */
  credentialHash: string;
  createdAt: number;
  updatedAt: number;
  /** Meldungs-IDs, die an dieses Geraet schon gingen. */
  notified: Record<string, number>;
}

export interface DeviceStoreData {
  /** Schluessel ist die `deviceId`. */
  devices: Record<string, DeviceRecord>;
}

export interface DeviceStore {
  read(): Promise<DeviceStoreData>;
  write(data: DeviceStoreData): Promise<void>;
}

export function emptyDeviceStore(): DeviceStoreData {
  return { devices: {} };
}

export function newDeviceId(): string {
  return randomUUID();
}

/** 32 Byte Zufall, base64url — im Client als Bearer-Token abgelegt. */
export function newCredential(): string {
  return randomBytes(32).toString("base64url");
}

export function hashCredential(credential: string): string {
  return createHash("sha256").update(credential).digest("hex");
}

/**
 * Vergleicht das vorgelegte Credential mit dem gespeicherten Hash, in
 * konstanter Zeit. Ein falsches Format ist schlicht „passt nicht“.
 */
export function credentialMatches(device: DeviceRecord, credential: string): boolean {
  const given = Buffer.from(hashCredential(credential), "hex");
  const stored = Buffer.from(device.credentialHash, "hex");
  return given.length === stored.length && timingSafeEqual(given, stored);
}

function normalise(value: unknown): DeviceStoreData {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<DeviceStoreData>;
  const devices = raw.devices && typeof raw.devices === "object" ? raw.devices : {};
  const out: Record<string, DeviceRecord> = {};
  for (const [deviceId, entry] of Object.entries(devices)) {
    if (!entry || typeof entry !== "object") continue;
    const device = entry as Partial<DeviceRecord>;
    if (typeof device.pushToken !== "string" || !device.pushToken) continue;
    if (typeof device.credentialHash !== "string") continue;
    if (device.platform !== "android" && device.platform !== "ios") continue;
    const locale = device.locale === "it" || device.locale === "en" ? device.locale : "de";
    out[deviceId] = {
      deviceId,
      installationId: typeof device.installationId === "string" ? device.installationId : "",
      platform: device.platform,
      pushToken: device.pushToken,
      locale,
      appVersion: typeof device.appVersion === "string" ? device.appVersion : "",
      credentialHash: device.credentialHash,
      createdAt: typeof device.createdAt === "number" ? device.createdAt : 0,
      updatedAt: typeof device.updatedAt === "number" ? device.updatedAt : 0,
      notified: device.notified && typeof device.notified === "object" ? device.notified : {},
    };
  }
  return { devices: out };
}

/** Lokaler Betrieb: JSON auf der Platte, ueberlebt Neustarts. */
export class FileDeviceStore implements DeviceStore {
  constructor(
    private readonly path = process.env.PUSH_DEVICE_STORE_PATH ?? "./data/push-devices.json",
  ) {}

  async read(): Promise<DeviceStoreData> {
    try {
      const text = await readFile(this.path, "utf8");
      return normalise(JSON.parse(text));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyDeviceStore();
      if (error instanceof SyntaxError) return emptyDeviceStore();
      throw error;
    }
  }

  async write(data: DeviceStoreData): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(data), "utf8");
    await rename(tmp, this.path);
  }
}

export class RedisDeviceStore implements DeviceStore {
  constructor(private readonly redis: RedisLike = createRedis()) {}

  async read(): Promise<DeviceStoreData> {
    return normalise(parseRedisJson<unknown>(await this.redis.get(REDIS_KEY)));
  }

  async write(data: DeviceStoreData): Promise<void> {
    await this.redis.set(REDIS_KEY, JSON.stringify(data));
  }
}

export function createDeviceStore(): DeviceStore {
  if (redisConfigured()) return new RedisDeviceStore();
  return new FileDeviceStore();
}

export interface RegisterDeviceInput {
  installationId: string;
  platform: DevicePlatform;
  pushToken: string;
  locale: Locale;
  appVersion: string;
}

/**
 * Legt ein Geraet an. Eine bestehende Registrierung derselben Installation
 * wird fortgeschrieben statt verdoppelt — nach einer Neuinstallation meldet
 * der Client dieselbe `installationId` mit neuem Token, und ein Credential
 * fuer ein Geraet, das es nicht mehr gibt, waere nur Ballast.
 *
 * Bekanntes Risiko, bewusst getragen: die Zuordnung geschieht allein ueber
 * die `installationId`, ohne Besitznachweis. Wer sie kennt, bekommt ein neues
 * Credential fuer das fremde Geraet und kann dessen Push-Token umbiegen. Die
 * `installationId` ist eine zufaellige UUID, die der Client erzeugt und die
 * der Server **nie** zurueckgibt — sie wirkt damit als Geheimnis, ohne eines
 * zu sein. Ein Besitznachweis (etwa das alte Credential) waere sauberer,
 * wuerde aber genau den Fall brechen, fuer den die Regel da ist: nach einer
 * Neuinstallation ist das alte Credential weg. Solange die Registrierung nur
 * Push-Zustellung umleitet und kein Konto oeffnet, ist das vertretbar.
 */
export async function registerDevice(
  store: DeviceStore,
  input: RegisterDeviceInput,
  now = Date.now(),
): Promise<{ device: DeviceRecord; credential: string }> {
  const data = await store.read();
  const existing = Object.values(data.devices).find(
    (device) => device.installationId === input.installationId && device.platform === input.platform,
  );
  const credential = newCredential();
  const device: DeviceRecord = existing
    ? {
        ...existing,
        pushToken: input.pushToken,
        locale: input.locale,
        appVersion: input.appVersion,
        credentialHash: hashCredential(credential),
        updatedAt: now,
      }
    : {
        deviceId: newDeviceId(),
        installationId: input.installationId,
        platform: input.platform,
        pushToken: input.pushToken,
        locale: input.locale,
        appVersion: input.appVersion,
        credentialHash: hashCredential(credential),
        createdAt: now,
        updatedAt: now,
        notified: {},
      };
  data.devices[device.deviceId] = device;
  await store.write(data);
  return { device, credential };
}

export async function updateDevice(
  store: DeviceStore,
  deviceId: string,
  patch: { pushToken?: string; locale?: Locale; appVersion?: string },
  now = Date.now(),
): Promise<DeviceRecord | null> {
  const data = await store.read();
  const device = data.devices[deviceId];
  if (!device) return null;
  const next: DeviceRecord = {
    ...device,
    pushToken: patch.pushToken ?? device.pushToken,
    locale: patch.locale ?? device.locale,
    appVersion: patch.appVersion ?? device.appVersion,
    updatedAt: now,
  };
  data.devices[deviceId] = next;
  await store.write(data);
  return next;
}

export async function deleteDevice(store: DeviceStore, deviceId: string): Promise<boolean> {
  const data = await store.read();
  if (!data.devices[deviceId]) return false;
  delete data.devices[deviceId];
  await store.write(data);
  return true;
}

export async function findDevice(
  store: DeviceStore,
  deviceId: string,
): Promise<DeviceRecord | null> {
  const data = await store.read();
  return data.devices[deviceId] ?? null;
}
