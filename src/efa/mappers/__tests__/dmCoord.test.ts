import { describe, expect, test } from "vitest";
import { mapDepartures } from "../dm";
import raw from "@/efa/__fixtures__/dm.coord.json";

describe("mapDepartures mit Umkreissuche", () => {
  test("liefert Abfahrten samt Haltestellenname", () => {
    const list = mapDepartures(raw);
    expect(list.length).toBeGreaterThan(0);
    expect(list[0].stopName).toBeTruthy();
    expect(list[0].line).toBeTruthy();
  });
});
