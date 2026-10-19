import { describe, expect, test } from "vitest";
import type { Connection } from "@/domain/connection";
import { shareText } from "../shareText";

const connection: Connection = {
  depart: "21:18",
  arrive: "22:09",
  duration: "00:51",
  interchange: 0,
  legs: [
    {
      line: "201",
      product: "Regionalbus",
      destination: "Meran",
      durationMin: 51,
      departure: { name: "Bozen, Bahnhof Bozen", platform: "C", planned: "21:18", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
      arrival: { name: "Meran, Bahnhof Meran", platform: "U", planned: "22:09", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
      intermediate: [],
    },
  ],
};

describe("shareText", () => {
  test("nennt Strecke, Zeiten und Linie in menschenlesbarer Form", () => {
    const text = shareText(connection);
    expect(text).toContain("Bozen, Bahnhof Bozen");
    expect(text).toContain("Meran, Bahnhof Meran");
    expect(text).toContain("21:18");
    expect(text).toContain("22:09");
    expect(text).toContain("201");
    expect(text).toContain("51 min");
  });

  test("nennt Umstiege nur, wenn es welche gibt", () => {
    expect(shareText(connection)).not.toContain("umsteigen");
    const withChange = { ...connection, interchange: 1 };
    expect(shareText(withChange)).toContain("1× umsteigen");
  });

  test("enthält keine erfundene Pünktlichkeit ohne Echtzeit", () => {
    expect(shareText(connection)).not.toContain("pünktlich");
    expect(shareText(connection)).not.toContain("+0");
  });
});
