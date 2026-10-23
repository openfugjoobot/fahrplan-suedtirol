import { describe, expect, it } from "vitest";
import { platformKind, platformLabel } from "@/domain/stop";

describe("platformKind", () => {
  it("liest die Gattung aus dem EFA-area-Code", () => {
    // 0-9 Bus, 40-49 Seilbahn, 50-59 Zug, 90-99 Fußweg.
    expect(platformKind("1")).toBe("bus");
    expect(platformKind("3")).toBe("bus");
    expect(platformKind("9")).toBe("bus");
    expect(platformKind("40")).toBe("cableway");
    expect(platformKind("51")).toBe("train");
    expect(platformKind("59")).toBe("train");
    expect(platformKind("90")).toBe("walk");
    expect(platformKind("99")).toBe("walk");
  });

  it("erfindet keine Gattung: alles außerhalb der Bereiche bleibt unknown", () => {
    expect(platformKind("100")).toBe("unknown");
    expect(platformKind("39")).toBe("unknown");
    expect(platformKind("")).toBe("unknown");
    expect(platformKind(undefined)).toBe("unknown");
    expect(platformKind("A")).toBe("unknown");
  });
});

describe("platformLabel", () => {
  it("nimmt Buchstabe oder Zahl als Kürzel", () => {
    expect(platformLabel("C")).toBe("C");
    expect(platformLabel(" 2 ")).toBe("2");
  });

  it('wertet leeren String und "-" als „kein Name"', () => {
    // EFA liefert bei namenlosen Steigen "" oder "-" — beides heisst: nur Kugel.
    expect(platformLabel("")).toBeNull();
    expect(platformLabel("   ")).toBeNull();
    expect(platformLabel("-")).toBeNull();
    expect(platformLabel(undefined)).toBeNull();
  });
});
