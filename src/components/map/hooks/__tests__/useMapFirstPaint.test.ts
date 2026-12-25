import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as ml from "maplibre-gl";

import { FIRST_PAINT_FALLBACK_MS, useMapFirstPaint } from "../useMapFirstPaint";

/**
 * Der Ladezustand endet mit `load` — Stil steht, erstes Bild gezeichnet.
 * Alles Weitere (Kacheln, Schriften, Haltestellen) laeuft sichtbar nach.
 */

type Handler = (event: unknown) => void;

function fakeMap({ loaded = false }: { loaded?: boolean } = {}) {
  const handlers = new Map<string, Set<Handler>>();
  const registrieren = (typ: string, fn: Handler) => {
    if (!handlers.has(typ)) handlers.set(typ, new Set());
    handlers.get(typ)!.add(fn);
  };
  const map = {
    loaded: () => loaded,
    on: registrieren,
    // `once` verhaelt sich wie `on`; die Tests loesen jeden Typ einmal aus.
    once: registrieren,
    off: (typ: string, fn: Handler) => {
      handlers.get(typ)?.delete(fn);
    },
  } as unknown as ml.Map;

  const emit = (typ: string) => {
    for (const fn of handlers.get(typ) ?? []) fn({});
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

  it("gibt beim ersten `load` frei", () => {
    const { map, emit } = fakeMap();
    const { result } = renderHook(() => useMapFirstPaint(map));

    expect(result.current).toBe(false);
    act(() => emit("load"));
    expect(result.current).toBe(true);
  });

  it("gibt auch bei `idle` frei, wenn `load` verpasst wurde", () => {
    const { map, emit } = fakeMap();
    const { result } = renderHook(() => useMapFirstPaint(map));

    act(() => emit("idle"));
    expect(result.current).toBe(true);
  });

  it("gibt die Karte frei, sobald jemand sie zieht", () => {
    const { map, emit } = fakeMap();
    const { result } = renderHook(() => useMapFirstPaint(map));

    act(() => emit("dragstart"));
    expect(result.current).toBe(true);
  });

  it("zeigt die Karte nach der Notnagel-Zeit, wenn nichts kommt", () => {
    const { map } = fakeMap();
    const { result } = renderHook(() => useMapFirstPaint(map));

    act(() => vi.advanceTimersByTime(FIRST_PAINT_FALLBACK_MS - 1));
    expect(result.current).toBe(false);

    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);
  });

  it("meldet sich beim Abbau ab und laesst keine Timer stehen", () => {
    const { map, emit, count } = fakeMap();
    const { unmount } = renderHook(() => useMapFirstPaint(map));

    expect(count("load")).toBe(1);
    unmount();
    expect(count("load")).toBe(0);
    expect(count("idle")).toBe(0);
    expect(count("dragstart")).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    // Ein spaeter Aufruf auf der entfernten Karte darf nichts mehr setzen.
    expect(() => emit("load")).not.toThrow();
  });
});
