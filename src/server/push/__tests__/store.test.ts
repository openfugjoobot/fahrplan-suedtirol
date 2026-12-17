import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  FilePushStore,
  emptyPushStore,
  pushSubscriptionKey,
} from "../store";

let dir: string | null = null;

afterEach(async () => {
  if (dir) {
    await rm(dir, { recursive: true, force: true });
    dir = null;
  }
});

describe("PushStore", () => {
  it("liefert ohne Datei einen leeren Stand", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-store-"));
    const store = new FilePushStore(join(dir, "store.json"));
    expect(await store.read()).toEqual(emptyPushStore());
  });

  it("schreibt und liest Abos und Meldungsstand", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-store-"));
    const path = join(dir, "store.json");
    const store = new FilePushStore(path);
    const data = {
      seeded: true,
      known: { "m-1": 1000 },
      subscriptions: {
        [pushSubscriptionKey("https://push.example/a")]: {
          endpoint: "https://push.example/a",
          keys: { p256dh: "p", auth: "a" },
          locale: "it" as const,
          createdAt: 1,
          notified: { "m-1": 1000 },
        },
      },
    };

    await store.write(data);
    expect(await store.read()).toEqual(data);
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual(data);
  });

  it("faellt bei kaputtem JSON auf leer zurueck", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-store-"));
    const path = join(dir, "store.json");
    const store = new FilePushStore(path);
    await store.write(emptyPushStore());
    await import("node:fs/promises").then((fs) => fs.writeFile(path, "{", "utf8"));
    expect(await store.read()).toEqual(emptyPushStore());
  });

  it("verwirft ungueltige Abo-Eintraege beim Lesen", async () => {
    dir = await mkdtemp(join(tmpdir(), "push-store-"));
    const path = join(dir, "store.json");
    await import("node:fs/promises").then((fs) =>
      fs.writeFile(
        path,
        JSON.stringify({ seeded: true, known: { a: 1 }, subscriptions: { x: { endpoint: 3 } } }),
      ),
    );
    const store = new FilePushStore(path);
    expect(await store.read()).toEqual({ seeded: true, known: { a: 1 }, subscriptions: {} });
  });
});
