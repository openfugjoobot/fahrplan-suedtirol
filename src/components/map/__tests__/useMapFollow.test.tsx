import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useMapFollow } from "../hooks/useMapFollow";

function fakeMap() {
  const handlers = new Map<string, Set<() => void>>();
  return {
    on: vi.fn((event: string, handler: () => void) => {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(handler);
    }),
    off: vi.fn((event: string, handler: () => void) => {
      handlers.get(event)?.delete(handler);
    }),
    getZoom: () => 14,
    emit(event: string) {
      for (const handler of handlers.get(event) ?? []) handler();
    },
  };
}

describe("useMapFollow", () => {
  const insets = { left: 0, top: 0, bottom: 0 };

  it("zentriert bei jeder neuen Position und nach Klick oder Ziehen", () => {
    const map = fakeMap();
    const camera = { request: vi.fn() };

    const { rerender, unmount } = renderHook(
      ({ point }: { point: string | null }) =>
        useMapFollow(map as never, point, {
          insets,
          camera: camera as never,
        }),
      { initialProps: { point: "11.1,46.1" } },
    );

    expect(camera.request).toHaveBeenCalledWith({
      source: "focus",
      kind: "point",
      lon: 11.1,
      lat: 46.1,
      zoom: null,
    });

    // Gleiche Position: kein doppelter Flug.
    rerender({ point: "11.1,46.1" });
    expect(camera.request).toHaveBeenCalledTimes(1);

    rerender({ point: "11.2,46.2" });
    expect(camera.request).toHaveBeenLastCalledWith({
      source: "focus",
      kind: "point",
      lon: 11.2,
      lat: 46.2,
      zoom: null,
    });

    // Klick und Ziehen brechen das Mitgehen nicht ab.
    act(() => map.emit("click"));
    expect(camera.request).toHaveBeenCalledTimes(3);
    expect(camera.request).toHaveBeenLastCalledWith({
      source: "focus",
      kind: "point",
      lon: 11.2,
      lat: 46.2,
      zoom: null,
    });

    act(() => map.emit("dragend"));
    expect(camera.request).toHaveBeenCalledTimes(4);

    /*
      Drehen, Neigen und Zoom mit zwei Fingern halten ihren Griffpunkt fest —
      danach gehoert der Standort wieder in die Mitte (gemeldet 26.12.).
    */
    for (const geste of ["rotateend", "pitchend", "zoomend"] as const) {
      act(() => map.emit(geste));
      expect(camera.request).toHaveBeenLastCalledWith({
        source: "focus",
        kind: "point",
        lon: 11.2,
        lat: 46.2,
        zoom: null,
      });
    }
    expect(camera.request).toHaveBeenCalledTimes(7);

    unmount();
    expect(map.off).toHaveBeenCalledWith("click", expect.any(Function));
    expect(map.off).toHaveBeenCalledWith("dragend", expect.any(Function));
    expect(map.off).toHaveBeenCalledWith("rotateend", expect.any(Function));
    expect(map.off).toHaveBeenCalledWith("pitchend", expect.any(Function));
    expect(map.off).toHaveBeenCalledWith("zoomend", expect.any(Function));
  });

  it("ohne Standort bleibt die Karte unberuehrt", () => {
    const map = fakeMap();
    const camera = { request: vi.fn() };
    renderHook(() =>
      useMapFollow(map as never, null, { insets, camera: camera as never }),
    );
    act(() => map.emit("click"));
    expect(camera.request).not.toHaveBeenCalled();
  });
});
