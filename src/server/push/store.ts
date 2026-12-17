import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { BlobNotFoundError, get, put } from "@vercel/blob";
import type { Locale } from "@/i18n/config";

/**
 * Wie lange eine bereits gemeldete Meldungs-ID noch bekannt bleibt. EFA
 * entfernt alte Meldungen laufend; die Liste darf nicht unbegrenzt wachsen.
 */
export const PUSH_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;

const BLOB_PATH = "push/store.json";

export interface PushSubscriptionRecord {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  locale: Locale;
  createdAt: number;
  /**
   * Meldungs-IDs, die an dieses Abo bereits geschickt (oder beim Anlegen als
   * Altbestand markiert) wurden. Ende-zu-Ende: schlaegt der Versand fehl, wird
   * die ID nicht eingetragen und beim naechsten Lauf erneut versucht.
   */
  notified: Record<string, number>;
}

export interface PushStoreData {
  /** Erster Lauf: Altbestand nur als gesehen markieren, nichts verschicken. */
  seeded: boolean;
  /** Alle bekannten Meldungs-IDs -> zuletzt gesehen (fuer Aufraeumen). */
  known: Record<string, number>;
  /** Schluessel ist der SHA-256 des Endpunkts. */
  subscriptions: Record<string, PushSubscriptionRecord>;
}

export function emptyPushStore(): PushStoreData {
  return { seeded: false, known: {}, subscriptions: {} };
}

export function pushSubscriptionKey(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex");
}

function normalise(value: unknown): PushStoreData {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<PushStoreData>;
  const known = raw.known && typeof raw.known === "object" ? raw.known : {};
  const subs = raw.subscriptions && typeof raw.subscriptions === "object" ? raw.subscriptions : {};
  const subscriptions: Record<string, PushSubscriptionRecord> = {};
  for (const [key, entry] of Object.entries(subs)) {
    if (!entry || typeof entry !== "object") continue;
    const sub = entry as Partial<PushSubscriptionRecord>;
    if (typeof sub.endpoint !== "string" || !sub.keys?.p256dh || !sub.keys?.auth) continue;
    const locale =
      sub.locale === "it" || sub.locale === "en" || sub.locale === "de" ? sub.locale : "de";
    subscriptions[key] = {
      endpoint: sub.endpoint,
      keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      locale,
      createdAt: typeof sub.createdAt === "number" ? sub.createdAt : 0,
      notified: sub.notified && typeof sub.notified === "object" ? sub.notified : {},
    };
  }
  return {
    seeded: raw.seeded === true,
    known: Object.fromEntries(
      Object.entries(known).filter(([, at]) => typeof at === "number"),
    ),
    subscriptions,
  };
}

export interface PushStore {
  read(): Promise<PushStoreData>;
  write(data: PushStoreData): Promise<void>;
}

/** Lokaler Betrieb (Dev, Docker): JSON auf der Platte, ueberlebt Neustarts. */
export class FilePushStore implements PushStore {
  constructor(private readonly path = process.env.PUSH_STORE_PATH ?? "./data/push-store.json") {}

  async read(): Promise<PushStoreData> {
    try {
      const text = await readFile(this.path, "utf8");
      return normalise(JSON.parse(text));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyPushStore();
      if (error instanceof SyntaxError) return emptyPushStore();
      throw error;
    }
  }

  async write(data: PushStoreData): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(data), "utf8");
    await rename(tmp, this.path);
  }
}

/**
 * Vercel hat keine gemeinsame Platte. Alle Abos und der Meldungsstand liegen
 * deshalb in EINEM privaten Blob: ein Lesevorgang je Prueflauf, geschrieben
 * wird nur bei Aenderungen.
 */
export class BlobPushStore implements PushStore {
  async read(): Promise<PushStoreData> {
    try {
      const result = await get(BLOB_PATH, { access: "private", useCache: false });
      if (!result || result.statusCode !== 200 || !result.stream) return emptyPushStore();
      const text = await new Response(result.stream as ReadableStream<Uint8Array>).text();
      return normalise(JSON.parse(text));
    } catch (error) {
      if (error instanceof BlobNotFoundError) return emptyPushStore();
      if (error instanceof SyntaxError) return emptyPushStore();
      throw error;
    }
  }

  async write(data: PushStoreData): Promise<void> {
    await put(BLOB_PATH, JSON.stringify(data), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      // Kein langes Edge-Caching: Abos und Versandstand muessen aktuell sein.
      cacheControlMaxAge: 60,
    });
  }
}

export function createPushStore(): PushStore {
  if (process.env.BLOB_READ_WRITE_TOKEN) return new BlobPushStore();
  return new FilePushStore();
}
