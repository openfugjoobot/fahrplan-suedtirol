import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useFares } from "@/hooks/useFares";
import type { Connection } from "@/domain/connection";

/*
  Der Preis gehoert zu einer Position der Trefferliste. Die Preissuche holt
  diese Liste erneut — also muessen ihre Filter mit, sonst zeigt `index` auf
  eine andere Fahrt und der Preis gehoert zu ihr.
*/
describe("useFares", () => {
  const urls: string[] = [];

  const connection = {
    depart: "11:35",
    arrive: "12:15",
    duration: "00:39",
    interchange: 0,
    legs: [{ departure: { date: "2026-10-18", planned: "11:35" } }],
  } as unknown as Connection;

  beforeEach(() => {
    urls.length = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        urls.push(String(url));
        return new Response(JSON.stringify({ tickets: [] }), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("schickt die Suchoptionen an /api/fares", async () => {
    renderHook(() =>
      useFares({
        connections: [connection],
        from: "66000468",
        to: "66000210",
        via: "66000123",
        date: "20261018",
        time: "1135",
        arrival: false,
        options: { routeType: "leastwalking", maxChanges: 1, wheelchair: true },
        locale: "de",
      }),
    );

    await waitFor(() => expect(urls.length).toBeGreaterThan(0));
    const query = new URL(urls[0], "http://localhost").searchParams;
    expect(query.get("via")).toBe("66000123");
    expect(query.get("routeType")).toBe("leastwalking");
    expect(query.get("maxChanges")).toBe("1");
    expect(query.get("wheelchair")).toBe("1");
    expect(query.get("bikeTakeAlong")).toBeNull();
  });

  it("laesst Standards weg, damit die URL nicht aufgeblaeht wird", async () => {
    renderHook(() =>
      useFares({
        connections: [connection],
        from: "66000468",
        to: "66000210",
        date: "20261018",
        time: "1135",
        arrival: false,
        options: { routeType: "leasttime" },
        locale: "de",
      }),
    );

    await waitFor(() => expect(urls.length).toBeGreaterThan(0));
    const query = new URL(urls[0], "http://localhost").searchParams;
    expect(query.get("routeType")).toBeNull();
    expect(query.get("via")).toBeNull();
  });
});
