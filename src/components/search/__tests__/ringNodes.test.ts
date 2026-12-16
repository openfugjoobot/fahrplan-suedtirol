import { describe, expect, it } from "vitest";
import type { Stop } from "@/domain/stop";
import { buildRingNodes } from "../ringNodes";

const stop = (id: string, name = id): Stop => ({ id, name });

describe("buildRingNodes", () => {
  it("nimmt nur Favoriten, in ihrer Reihenfolge", () => {
    // Zuletzt gesuchte Halte gehoeren nicht an den Ring (Wunsch 17.12.).
    expect(
      buildRingNodes([stop("a", "A"), stop("b", "B")], null).map((s) => s.id),
    ).toEqual(["a", "b"]);
  });

  it("entfernt Doppelte", () => {
    expect(buildRingNodes([stop("a"), stop("b"), stop("a")], null).map((s) => s.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("laesst den eigenen Standort weg", () => {
    expect(buildRingNodes([stop("a"), stop("here")], "here").map((s) => s.id)).toEqual(["a"]);
  });

  it("begrenzt auf max", () => {
    const viele = Array.from({ length: 10 }, (_, i) => stop(`s${i}`));
    // Voreinstellung: hoechstens fuenf Halte am Ring.
    expect(buildRingNodes(viele, null)).toHaveLength(5);
    expect(buildRingNodes(viele, null, 4)).toHaveLength(4);
  });

  it("ignoriert Eintraege ohne id", () => {
    expect(buildRingNodes([{ id: "", name: "x" } as Stop, stop("a")], null)).toHaveLength(1);
  });
});
