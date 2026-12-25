import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as ml from "maplibre-gl";

import { FIRST_PAINT_FALLBACK_MS, useMapFirstPaint } from "../useMapFirstPaint";

/**
 * Der Ladezustand der Karte haengt an `idle`, nicht an `load`: `load` kommt,
 * wenn der Stil steht — die Kacheln fehlen dann noch (gemessen 25.12.).
 */

function fakeMap({ loaded = false }: { loaded?: boolean } = {}) {
  const handlers = new Map<string, Set<() => void>>();
  const map = {
    loaded: () => loaded,
    once: (typ: string, fn: () => void) => {
      if (!handlers.has(typ)) handlers.set(typ, new Set());
      handlers.get(typ)!.add(fn);
    },
    off: (typ: string, fn: () => void) => {
      handlers.get(typ)?.delete(fn);
    },
  } as unknown as ml.Map;

  const emit = (typ: string) => {
    for (const fn of handlers.get(typ) ?? []) fn();
    handlers.get(typ)?.clear();
  };
  const count = (typ: string) => handlers.get(typ)?.size ?? 0;

  return { map, emit, count };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useMapFirstPaint", () => {
  it("ohne Karte noch nicht gezeichnet", () => {
    const { result } = renderHook(() => useMapFirstPaint(null));
    expect(result.current).toBe(false);
  });

  it("ist sofort fertig, wenn die Karte schon gezeichnet hat (Cache)", () => {
    const { map } = fakeMap({ loaded: true });
    const { result } = renderHook(() => useMapFirstPaint(map));
    expect(result.current).toBe(true);
  });

  it("wartet auf `idle` statt auf `load`", () => {
    const { map, emit } = fakeMap();
    const { result } = renderHook(() => useMapFirstPaint(map));

    expect(result.current).toBe(false);
    act(() => emit("load"));
    expect(result.current).toBe(false);

    act(() => emit("idle"));
    expect(result.current).toBe(true);
  });

  it("gibt die Karte frei, sobald jemand sie zieht", () => {
    const { map, emit } = fakeMap();
    const { result } = renderHook(() => useMapFirstPaint(map));

    expect(result.current).toBe(false);
    act(() => emit("dragstart"));
    expect(result.current).toBe(true);
  });

  it("zeigt die Karte nach der Notnagel-Zeit, wenn `idle` ausbleibt", () => {
    const { map } = fakeMap();
    const { result } = renderHook(() => useMapFirstPaint(map));

    act(() => vi.advanceTimersByTime(FIRST_PAINT_FALLBACK_MS - 1));
    expect(result.current).toBe(false);

    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);
  });

  it("meldet sich beim Abbau ab und laesst keinen Timer stehen", () => {
    const { map, emit, count } = fakeMap();
    const { unmount } = renderHook(() => useMapFirstPaint(map));

    expect(count("idle")).toBe(1);
    unmount();
    expect(count("idle")).toBe(0);
    expect(count("dragstart")).toBe(0);
    // Ein spaeter Aufruf auf der entfernten Karte darf nichts mehr setzen.
    expect(() => emit("idle")).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });
});
