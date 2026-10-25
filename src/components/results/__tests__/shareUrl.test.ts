import { describe, expect, test } from "vitest";
import type { Connection } from "@/domain/connection";
import { shareUrl, departuresShareUrl } from "../shareUrl";

const connection: Connection = {
  depart: "22:18",
  arrive: "23:14",
  duration: "00:56",
  interchange: 0,
  legs: [
    {
      line: "201",
      product: "Regionalbus",
      destination: "Meran",
      durationMin: 56,
      departure: { name: "Bozen, Bahnhof Bozen", platform: "C", planned: "22:18", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
      arrival: { name: "Meran, Bahnhof Meran", platform: "U", planned: "23:14", realtime: null, punctuality: { kind: "unknown" }, cancelled: false },
      intermediateStops: [],
    },
  ],
};

const stop = (id: string, name: string) => ({ id, name, coords: "11.35,46.49" }) as never;

describe("shareUrl", () => {
  test("enthält Start, Ziel, Datum und Zeit als Parameter", () => {
    const url = shareUrl({
      base: "https://fahrplan.fugjoo.com/de",
      from: stop("66000468", "Bozen, Bahnhof Bozen"),
      to: stop("66000210", "Meran, Bahnhof Meran"),
      date: "2026-10-19",
      time: "22:18",
      arrival: false,
      connection,
    });

    const parsed = new URL(url);
    expect(parsed.searchParams.get("from")).toBe("66000468");
    expect(parsed.searchParams.get("to")).toBe("66000210");
    expect(parsed.searchParams.get("date")).toBe("2026-10-19");
    expect(parsed.searchParams.get("time")).toBe("22:18");
    expect(parsed.searchParams.get("arr")).toBeNull();
  });

  test("markiert Ankunftssuchen", () => {
    const url = shareUrl({
      base: "https://fahrplan.fugjoo.com",
      from: stop("1", "A"),
      to: stop("2", "B"),
      date: "2026-10-19",
      time: "09:00",
      arrival: true,
      connection,
    });

    expect(new URL(url).searchParams.get("arr")).toBe("1");
  });

  test("ergänzt keine leeren Parameter", () => {
    const url = shareUrl({
      base: "https://fahrplan.fugjoo.com",
      from: null,
      to: null,
      date: "",
      time: "",
      arrival: false,
      connection,
    });

    expect(new URL(url).search).toBe("");
  });
});

describe("departuresShareUrl", () => {
  const stop = { id: "66002084", name: "Waltherplatz", place: "Bozen", coords: "11.354295,46.497856" };

  test("trägt die Haltestelle vollständig im Link", () => {
    const parsed = new URL(departuresShareUrl({ base: "https://fahrplan.fugjoo.com/", stop }));
    expect(parsed.searchParams.get("stop")).toBe("66002084");
    expect(parsed.searchParams.get("name")).toBe("Waltherplatz");
    expect(parsed.searchParams.get("place")).toBe("Bozen");
    expect(parsed.searchParams.get("coord")).toBe("11.354295,46.497856");
  });

  test("ohne Haltestelle bleibt die nackte Adresse", () => {
    const parsed = new URL(departuresShareUrl({ base: "https://fahrplan.fugjoo.com/", stop: null }));
    expect(parsed.search).toBe("");
  });
});
