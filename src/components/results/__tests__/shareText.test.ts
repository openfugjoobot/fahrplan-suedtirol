import { describe, expect, test } from "vitest";
import type { Connection } from "@/domain/connection";
import { shareText, departuresShareText } from "../shareText";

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
      intermediateStops: [],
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

describe("departuresShareText", () => {
  const departures = [
    { stopName: "Waltherplatz", line: "1", product: "Bus", destination: "Grieser Platz", planned: "14:32", realtime: null, punctuality: { kind: "unknown" as const }, platform: null, countdownMin: null },
    { stopName: "Waltherplatz", line: "3", product: "Bus", destination: "Kaiserau", planned: "14:35", realtime: "14:37", punctuality: { kind: "unknown" as const }, platform: "A", countdownMin: 3 },
  ];

  test("nennt Ort, Abfahrten und Absender", () => {
    const text = departuresShareText({ stopName: "Waltherplatz", place: "Bozen", departures });
    const lines = text.split("\n");
    expect(lines[0]).toBe("Abfahrten ab Bozen, Waltherplatz");
    expect(text).toContain("14:32 1 → Grieser Platz");
    expect(lines[lines.length - 1]).toBe("fahrplan·südtirol");
  });

  test("bevorzugt Echtzeit", () => {
    const text = departuresShareText({ stopName: "Waltherplatz", departures });
    expect(text).toContain("14:37 3 → Kaiserau");
    expect(text).not.toContain("14:35");
  });

  test("doppelt den Ort nicht, wenn er schon im Namen steht", () => {
    const text = departuresShareText({ stopName: "Bozen, Waltherplatz", place: "Bozen", departures });
    expect(text.split("\n")[0]).toBe("Abfahrten ab Bozen, Waltherplatz");
  });
});
