import { describe, expect, it, vi } from "vitest";

vi.mock("@/efa/client", () => ({ efaGet: vi.fn(async () => ({ ok: true })) }));

vi.mock("@/server/cache", () => {
  const store = new Map<string, unknown>();
  return {
    cache: {
      wrap: async (key: string, _ttl: number, compute: () => Promise<unknown>) => {
        if (store.has(key)) return store.get(key);
        const value = await compute();
        store.set(key, value);
        return value;
      },
      ping: () => {},
    },
  };
});

import { GET } from "@/app/api/health/route";
import { efaGet } from "@/efa/client";

/**
 * `/api/health` fragt EFA. Ohne Zwischenspeicher war jeder GET eine echte
 * Anfrage beim Backend — der billigste Hebel gegen EFA, den die App hatte.
 */
describe("GET /api/health", () => {
  it("fragt EFA hoechstens einmal pro kurzem Fenster", async () => {
    vi.mocked(efaGet).mockClear();

    const erste = await GET();
    const zweite = await GET();

    expect(erste.status).toBe(200);
    expect(zweite.status).toBe(200);
    expect(efaGet).toHaveBeenCalledTimes(1);
  });

  it("darf nicht aus einem Cache beantwortet werden", async () => {
    const response = await GET();
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
