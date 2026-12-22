import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SHEET_MOTION_MS } from "@/lib/sheetGeometry";
import { useSheetState } from "../useSheetState";

/**
 * Die Blattstufen und der Karten-Inset. Die Regeln darin sind aus Messungen
 * entstanden — hier werden sie festgehalten, ohne dass ein Blatt im DOM
 * stehen muss (`sheetInsetFor` faellt ohne Blatt auf die Rechnung zurueck).
 */

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Nachmessung laufen lassen: sie endet, wenn zwei Werte gleich bleiben. */
function nachmessen(dauer = 600) {
  act(() => {
    vi.advanceTimersByTime(dauer);
  });
}

describe("useSheetState", () => {
  it("startet klein: beide Blätter auf peek", () => {
    const { result } = renderHook(() => useSheetState());
    expect(result.current.listSnap).toBe("peek");
    expect(result.current.detailSnap).toBe("peek");
    expect(result.current.sheetInset).toBe(0);
  });

  it("zieht den Inset beim Aufziehen der Liste nach", () => {
    const { result } = renderHook(() => useSheetState());
    act(() => result.current.settleList("full"));
    expect(result.current.listSnap).toBe("full");

    nachmessen();
    expect(result.current.sheetInset).toBeGreaterThan(0);
  });

  it("folgt auch dem Detail, nicht nur der Liste", () => {
    /*
      Vorher blieb der Inset beim Ziehen des Details stehen; die Kamera passte
      die Route auf den alten Rand ein (gemessen 12.12.).
    */
    const { result } = renderHook(() => useSheetState());
    act(() => result.current.settleList("peek"));
    nachmessen();
    const klein = result.current.sheetInset;

    act(() => result.current.settleDetail("full"));
    nachmessen();
    expect(result.current.detailSnap).toBe("full");
    expect(result.current.sheetInset).toBeGreaterThan(klein);
  });

  it("nimmt bei zwei Umschaltungen im selben Fenster nur die letzte Stufe", () => {
    // Sonst kam 300 ms nach dem ERSTEN Umschalten ein Inset zur veralteten
    // Stufe — die Route zentrierte auf dem falschen Streifen.
    const { result } = renderHook(() => useSheetState());
    act(() => {
      result.current.applySheetInset("full");
      result.current.applySheetInset("peek");
    });
    nachmessen();

    const nurPeek = renderHook(() => useSheetState());
    act(() => nurPeek.result.current.applySheetInset("peek"));
    nachmessen();

    expect(result.current.sheetInset).toBe(nurPeek.result.current.sheetInset);
  });

  it("setzt nach settlePeek die Stufe nach der Animation noch einmal", () => {
    // Die Höhe steht erst nach der Animation fest; ohne den zweiten Griff
    // blieb „in der Nähe" auf full (gemeldet).
    const { result } = renderHook(() => useSheetState());
    act(() => result.current.setListSnap("full"));
    act(() => result.current.setDetailSnap("full"));

    act(() => result.current.settlePeek());
    expect(result.current.listSnap).toBe("peek");
    expect(result.current.detailSnap).toBe("peek");

    // Von Hand wieder aufziehen: der zweite Griff zieht es zurück auf peek.
    act(() => result.current.setListSnap("full"));
    act(() => {
      vi.advanceTimersByTime(SHEET_MOTION_MS + 60);
    });
    expect(result.current.listSnap).toBe("peek");
  });

  it("meldet den Inset erst, wenn er steht", () => {
    /*
      Eine Messung bei fester Zeit traf gelegentlich ein Zwischenbild der
      Animation; die Kamera passte die Route dann auf einen Rand ein, den es
      nicht mehr gab (gemessen 12.12.). Deshalb: messen, bis zwei Werte gleich
      bleiben.
    */
    const { result } = renderHook(() => useSheetState());
    act(() => result.current.applySheetInset("full"));
    // Direkt nach dem Aufruf steht der erste Messwert.
    const erste = result.current.sheetInset;
    expect(erste).toBeGreaterThan(0);

    nachmessen(2000);
    // Und er bleibt danach stehen (kein Timer mehr unterwegs).
    const danach = result.current.sheetInset;
    nachmessen(2000);
    expect(result.current.sheetInset).toBe(danach);
  });
});
