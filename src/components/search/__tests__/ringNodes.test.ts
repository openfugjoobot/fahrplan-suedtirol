import { describe, expect, it } from "vitest";
import type { Stop } from "@/domain/stop";
import { buildRingNodes } from "../ringNodes";

const stop = (id: string, name = id): Stop => ({ id, name });

describe("buildRingNodes", () => {
  it("Favoriten zuerst, dann Verlauf, doppelt entfernt", () => {
    const favoriten = [stop("a", "A"), stop("b", "B")];
    const verlauf = [stop("b", "B"), stop("c", "C"), stop("a", "A")];
    expect(buildRingNodes(favoriten, verlauf, null).map((s) => s.id)).toEqual(["a", "b", "c"]);
  });

  it("laesst den eigenen Standort weg", () => {
    expect(
      buildRingNodes([stop("a"), stop("here")], [stop("b")], "here").map((s) => s.id),
    ).toEqual(["a", "b"]);
  });

  it("begrenzt auf max", () => {
    const viele = Array.from({ length: 10 }, (_, i) => stop(`s${i}`));
    // Voreinstellung: hoechstens fuenf Halte am Ring.
    expect(buildRingNodes(viele, [], null)).toHaveLength(5);
    expect(buildRingNodes(viele, [], null, 4)).toHaveLength(4);
  });

  it("ignoriert Eintraege ohne id", () => {
    expect(buildRingNodes([{ id: "", name: "x" } as Stop, stop("a")], [], null)).toHaveLength(1);
  });
});
